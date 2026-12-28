#include "AxonpdfModule.h"

#include <ReactCommon/TurboModuleUtils.h>

#include <atomic>
#include <cmath>
#include <condition_variable>
#include <cstring>
#include <deque>
#include <exception>
#include <fstream>
#include <functional>
#include <future>
#include <iterator>
#include <memory>
#include <mutex>
#include <optional>
#include <stdexcept>
#include <vector>

#include <pthread.h>

#include "axonpdf.h"

#ifdef __ANDROID__
#include <fbjni/fbjni.h>
#endif

namespace facebook::react {

namespace {

struct Bytes : jsi::MutableBuffer {
  std::vector<uint8_t> bytes;
  explicit Bytes(std::vector<uint8_t> b) : bytes(std::move(b)) {}
  size_t size() const override { return bytes.size(); }
  uint8_t *data() override { return bytes.data(); }
};

jsi::ArrayBuffer arrayBuffer(jsi::Runtime &rt, std::vector<uint8_t> bytes) {
  return jsi::ArrayBuffer(rt, std::make_shared<Bytes>(std::move(bytes)));
}

/** A Uint8Array's bytes, copied into a buffer from `axonpdf_alloc` (the engine takes those). */
std::pair<uint8_t *, size_t> engineBytes(jsi::Runtime &rt, const jsi::Value &value) {
  auto view = value.asObject(rt);
  auto buffer = view.getPropertyAsObject(rt, "buffer").getArrayBuffer(rt);
  auto offset = static_cast<size_t>(view.getProperty(rt, "byteOffset").asNumber());
  auto len = static_cast<size_t>(view.getProperty(rt, "byteLength").asNumber());
  auto ptr = axonpdf_alloc(len);
  if (len) std::memcpy(ptr, buffer.data(rt) + offset, len);
  return {ptr, len};
}

/** UTF-8 text in a buffer from `axonpdf_alloc`, for the calls that take it. */
std::pair<uint8_t *, size_t> engineText(const std::string &text) {
  auto ptr = axonpdf_alloc(text.size());
  if (!text.empty()) std::memcpy(ptr, text.data(), text.size());
  return {ptr, text.size()};
}

/** A NUL-terminated string the engine allocated, read and freed. */
std::string takeString(char *ptr) {
  std::string text(ptr);
  axonpdf_dealloc(reinterpret_cast<uint8_t *>(ptr), text.size() + 1);
  return text;
}

/** A string for the engine to free: NUL-terminated, from `axonpdf_alloc`. */
char *engineString(const std::string &text) {
  auto ptr = axonpdf_alloc(text.size() + 1);
  std::memcpy(ptr, text.data(), text.size());
  ptr[text.size()] = 0;
  return reinterpret_cast<char *>(ptr);
}

} // namespace

/** A thread that runs jobs in order, until its module goes and it has none left. */
struct EngineThread {
  std::mutex mutex;
  std::condition_variable ready;
  std::deque<std::function<void()>> jobs;
  bool stopped = false;
  /** The phase report taken after the last engine call while profiling; the JS thread reads it. */
  std::string report;

  void post(std::function<void()> job) {
    {
      std::lock_guard lock(mutex);
      jobs.push_back(std::move(job));
    }
    ready.notify_one();
  }

  void run() {
    for (;;) {
      std::unique_lock lock(mutex);
      ready.wait(lock, [&] { return stopped || !jobs.empty(); });
      if (jobs.empty()) return;
      auto job = std::move(jobs.front());
      jobs.pop_front();
      lock.unlock();
      job();
    }
  }

  static std::shared_ptr<EngineThread> start() {
    auto self = std::make_shared<EngineThread>();
    // The engine recurses through deep trees, as it did on the JS thread: a new thread's default
    // stack is too small for that (512 KB on iOS).
    pthread_attr_t attr;
    pthread_attr_init(&attr);
    pthread_attr_setstacksize(&attr, 8 << 20);
    pthread_attr_setdetachstate(&attr, PTHREAD_CREATE_DETACHED);
    pthread_t id;
    using Held = std::shared_ptr<EngineThread>;
    auto held = new Held(self);
    auto body = [](void *arg) -> void * {
      std::unique_ptr<Held>(static_cast<Held *>(arg))->get()->run();
      return nullptr;
    };
    auto failed = pthread_create(&id, &attr, body, held);
    pthread_attr_destroy(&attr);
    if (failed) {
      delete held;
      throw std::runtime_error("axonpdf couldn't start its engine thread");
    }
    return self;
  }
};

namespace {

std::atomic<bool> profiling = false;

/**
 * One engine. Its JS values (the call's functions and promise) are only touched on the JS thread;
 * the engine thread reaches them through `onJs`.
 */
struct Engine : std::enable_shared_from_this<Engine> {
  jsi::Runtime &rt;
  std::shared_ptr<CallInvoker> js;
  std::shared_ptr<EngineThread> thread;
  AxonpdfHandle *handle = axonpdf_new();
  bool rowsCallbackSet = false;
  /** A render, begin or pushRows is running (JS thread only). */
  bool running = false;
  std::optional<jsi::Function> onChunk;
  std::optional<jsi::Object> callbacks;
  std::shared_ptr<Promise> promise;
  /** A JS error can't unwind through the engine: it waits here until the call returns. */
  std::exception_ptr error;
  /** Why a queued addFont or addImage failed; the next render fails with it. */
  std::string addError;
  /** The rows id `begin` or `pushRows` wrote. */
  uint32_t rowsId = 0;

  Engine(jsi::Runtime &rt, AxonpdfModule &module)
      : rt(rt), js(module.js()), thread(module.thread) {}
  ~Engine() {
    if (handle) thread->post([h = handle] { axonpdf_free(h); });
  }

  /**
   * From the engine thread: runs `f` on the JS thread and waits for it.
   * ponytail: a reload during a render leaves this waiting, and that module's engine thread with
   * it; the new module has its own.
   */
  void onJs(const std::function<void()> &f) {
    auto done = std::make_shared<std::promise<void>>();
    auto answered = done->get_future();
    js->invokeAsync([&f, done] {
      try {
        f();
      } catch (...) {
      }
      done->set_value();
    });
    answered.wait();
  }

  jsi::Value value(double n) { return n; }
  jsi::Value value(const std::string &text) { return jsi::String::createFromUtf8(rt, text); }

  /** Calls `callbacks[name](args...)` on the JS thread; its string goes back to the engine,
   * anything else as null. */
  template <typename... Args>
  char *call(const char *name, Args... args) {
    char *out = nullptr;
    onJs([&] {
      // Not JSON: after a JS error the engine stops at its next read of an answer.
      if (error) {
        out = engineString("!");
        return;
      }
      try {
        auto fn = callbacks->getProperty(rt, name);
        if (!fn.isObject()) return;
        auto result = fn.asObject(rt).asFunction(rt).call(rt, value(args)...);
        if (result.isString()) out = engineString(result.getString(rt).utf8(rt));
      } catch (...) {
        error = std::current_exception();
        out = engineString("!");
      }
    });
    return out;
  }

  /** Queues an addFont or addImage; the first failure is kept for the next render. */
  void add(std::function<int32_t(AxonpdfHandle *)> f) {
    if (!handle) throw jsi::JSError(rt, "The engine was freed");
    thread->post([this, self = shared_from_this(), h = handle, f = std::move(f)] {
      if (f(h) != 0 && addError.empty()) {
        auto message = axonpdf_last_error(h);
        addError = message ? message : "the engine failed";
      }
    });
  }

  /**
   * Starts an engine call on the engine thread with the JS functions it calls back, and gives a
   * promise of what `result` makes of its status, back on the JS thread.
   */
  jsi::Value start(const jsi::Value &chunk, const jsi::Value &fns,
                   std::function<int32_t(AxonpdfHandle *)> work,
                   std::function<jsi::Value(int32_t)> result) {
    if (!handle) throw jsi::JSError(rt, "The engine was freed");
    if (running) throw jsi::JSError(rt, "The engine is already rendering");
    running = true;
    onChunk = chunk.asObject(rt).asFunction(rt);
    callbacks = fns.isObject() ? fns.asObject(rt) : jsi::Object(rt);
    return createPromiseAsJSIValue(rt, [this, self = shared_from_this(), work = std::move(work),
                                        result = std::move(result)](
                                           jsi::Runtime &, std::shared_ptr<Promise> p) {
      promise = std::move(p);
      thread->post([this, self, h = handle, work, result] {
        auto status = addError.empty() ? work(h) : -1;
        auto report =
            profiling ? std::optional(takeString(axonpdf_profile_report())) : std::nullopt;
        js->invokeAsync([this, self, status, result, report] { settle(status, result, report); });
      });
    });
  }

  /** On the JS thread once the engine call returned: drops its JS functions and settles. */
  void settle(int32_t status, const std::function<jsi::Value(int32_t)> &result,
              const std::optional<std::string> &report) {
    if (report) thread->report = *report;
    running = false;
    onChunk.reset();
    callbacks.reset();
    auto p = std::move(promise);
    try {
      if (auto e = std::exchange(error, nullptr)) std::rethrow_exception(e);
      if (!addError.empty()) throw jsi::JSError(rt, std::exchange(addError, ""));
      p->resolve(result(status));
    } catch (const jsi::JSError &e) {
      p->reject_.call(rt, e.value());
    } catch (const std::exception &e) {
      p->reject_.call(rt, jsi::JSError(rt, e.what()).value());
    }
  }
};

Engine *self(void *user) {
  return static_cast<Engine *>(user);
}

void output(void *user, const uint8_t *bytes, uintptr_t len) {
  auto e = self(user);
  std::vector<uint8_t> chunk(bytes, bytes + len);
  e->onJs([&] {
    if (e->error || !e->onChunk) return;
    try {
      e->onChunk->call(e->rt, arrayBuffer(e->rt, std::move(chunk)));
    } catch (...) {
      e->error = std::current_exception();
    }
  });
}

char *render(void *user, uint32_t id, uint32_t page, int32_t total, int32_t subPage,
             int32_t subTotal, int32_t isLast, int32_t totalPending) {
  return self(user)->call("render", (double)id, (double)page, (double)total, (double)subPage,
                          (double)subTotal, (double)isLast, (double)totalPending);
}

char *paint(void *user, uint32_t id, float width, float height) {
  return self(user)->call("paint", (double)id, (double)width, (double)height);
}

char *hyphenate(void *user, uint32_t id, const uint8_t *word, uintptr_t len) {
  return self(user)->call("hyphenate", (double)id,
                          std::string(reinterpret_cast<const char *>(word), len));
}

char *rows(void *user, uint32_t id) {
  return self(user)->call("rows", (double)id);
}

/** `{status, id}`: as `axonpdf_render_begin` returns, with the rows id it wrote. */
jsi::Value step(jsi::Runtime &rt, int32_t status, uint32_t id) {
  jsi::Object out(rt);
  out.setProperty(rt, "status", status);
  out.setProperty(rt, "id", (double)id);
  return out;
}

using Method = std::function<jsi::Value(jsi::Runtime &, const jsi::Value *, size_t)>;

void method(jsi::Runtime &rt, jsi::Object &target, const char *name, unsigned argc, Method fn) {
  target.setProperty(
      rt, name,
      jsi::Function::createFromHostFunction(
          rt, jsi::PropNameID::forAscii(rt, name), argc,
          [fn = std::move(fn)](jsi::Runtime &rt, const jsi::Value &, const jsi::Value *args,
                               size_t count) { return fn(rt, args, count); }));
}

/** The engine's methods on a JS object; the engine is freed by `free` or with the object. */
jsi::Value createEngine(jsi::Runtime &rt, TurboModule &module, const jsi::Value *, size_t) {
  auto e = std::make_shared<Engine>(rt, static_cast<AxonpdfModule &>(module));
  axonpdf_set_render_callback(e->handle, render, e.get());
  axonpdf_set_paint_callback(e->handle, paint, e.get());
  axonpdf_set_hyphenation_callback(e->handle, hyphenate, e.get());
  jsi::Object engine(rt);

  method(rt, engine, "addFont", 4, [e](jsi::Runtime &rt, const jsi::Value *args, size_t) {
    auto family = args[0].getString(rt).utf8(rt);
    auto weight = (uint16_t)args[1].asNumber();
    auto italic = args[2].getBool();
    auto [ptr, len] = engineBytes(rt, args[3]);
    // The engine takes the font bytes; the name is only borrowed.
    e->add([family, weight, italic, ptr, len](AxonpdfHandle *h) {
      return axonpdf_add_font(h, reinterpret_cast<const uint8_t *>(family.data()), family.size(),
                              weight, italic, ptr, len);
    });
    return jsi::Value::undefined();
  });
  method(rt, engine, "addImage", 2, [e](jsi::Runtime &rt, const jsi::Value *args, size_t) {
    auto id = (uint32_t)args[0].asNumber();
    auto [ptr, len] = engineBytes(rt, args[1]);
    e->add([id, ptr, len](AxonpdfHandle *h) { return axonpdf_add_image(h, id, ptr, len); });
    return jsi::Value::undefined();
  });
  method(rt, engine, "render", 3, [e](jsi::Runtime &rt, const jsi::Value *args, size_t) {
    auto [ptr, len] = engineText(args[0].getString(rt).utf8(rt));
    auto wantsRows = args[2].isObject() && args[2].asObject(rt).getProperty(rt, "rows").isObject();
    auto setRows = wantsRows && !e->rowsCallbackSet;
    e->rowsCallbackSet = e->rowsCallbackSet || wantsRows;
    return e->start(
        args[1], args[2],
        [e = e.get(), ptr, len, setRows](AxonpdfHandle *h) {
          if (setRows) axonpdf_set_rows_callback(h, rows, e);
          // The engine takes the JSON and reads it in place.
          return axonpdf_render(h, ptr, len, output, e);
        },
        [](int32_t status) { return jsi::Value(status); });
  });
  method(rt, engine, "begin", 3, [e](jsi::Runtime &rt, const jsi::Value *args, size_t) {
    auto [ptr, len] = engineText(args[0].getString(rt).utf8(rt));
    return e->start(
        args[1], args[2],
        [e = e.get(), ptr, len](AxonpdfHandle *h) {
          return axonpdf_render_begin(h, ptr, len, output, e, &e->rowsId);
        },
        [e = e.get()](int32_t status) { return step(e->rt, status, e->rowsId); });
  });
  method(rt, engine, "pushRows", 4, [e](jsi::Runtime &rt, const jsi::Value *args, size_t) {
    auto id = (uint32_t)args[0].asNumber();
    auto batch = args[1].getString(rt).utf8(rt);
    return e->start(
        args[2], args[3],
        [e = e.get(), id, batch](AxonpdfHandle *h) {
          return axonpdf_push_rows(h, id, reinterpret_cast<const uint8_t *>(batch.data()),
                                   batch.size(), output, e, &e->rowsId);
        },
        [e = e.get()](int32_t status) { return step(e->rt, status, e->rowsId); });
  });
  // Read once a render settled, when the engine thread is done with this engine.
  method(rt, engine, "pages", 0, [e](jsi::Runtime &rt, const jsi::Value *, size_t) {
    return jsi::String::createFromUtf8(rt, takeString(axonpdf_pages(e->handle)));
  });
  method(rt, engine, "lastError", 0, [e](jsi::Runtime &rt, const jsi::Value *, size_t) {
    auto message = axonpdf_last_error(e->handle);
    return message ? jsi::Value(jsi::String::createFromUtf8(rt, message)) : jsi::Value::null();
  });
  method(rt, engine, "free", 0, [e](jsi::Runtime &rt, const jsi::Value *, size_t) {
    if (e->running) throw jsi::JSError(rt, "The engine is still rendering");
    if (e->handle) e->thread->post([h = e->handle] { axonpdf_free(h); });
    e->handle = nullptr;
    return jsi::Value::undefined();
  });
  return engine;
}

jsi::Value pageWidth(jsi::Runtime &rt, TurboModule &, const jsi::Value *args, size_t) {
  auto props = args[0].getString(rt).utf8(rt);
  return axonpdf_page_width(reinterpret_cast<const uint8_t *>(props.data()), props.size());
}

jsi::Value hyphenateBuiltin(jsi::Runtime &rt, TurboModule &, const jsi::Value *args, size_t) {
  auto word = args[0].getString(rt).utf8(rt);
  auto out = axonpdf_hyphenate_builtin(reinterpret_cast<const uint8_t *>(word.data()), word.size());
  return jsi::String::createFromUtf8(rt, takeString(out));
}

jsi::Value totalPagesMarker(jsi::Runtime &rt, TurboModule &, const jsi::Value *, size_t) {
  return jsi::String::createFromUtf8(rt, axonpdf_total_pages_marker());
}

/** Phase timing is kept per thread, so it's switched on the engine thread. */
jsi::Value profile(jsi::Runtime &, TurboModule &module, const jsi::Value *args, size_t) {
  auto on = args[0].getBool();
  profiling = on;
  auto &thread = static_cast<AxonpdfModule &>(module).thread;
  thread->post([on] { axonpdf_profile(on); });
  return jsi::Value::undefined();
}

/** The report the engine thread took after its last engine call. */
jsi::Value profileReport(jsi::Runtime &rt, TurboModule &module, const jsi::Value *, size_t) {
  auto &report = static_cast<AxonpdfModule &>(module).thread->report;
  return jsi::String::createFromUtf8(rt, report.empty() ? takeString(axonpdf_profile_report())
                                                         : report);
}

#ifdef __ANDROID__
struct JAxonpdfAssets : jni::JavaClass<JAxonpdfAssets> {
  static constexpr auto kJavaDescriptor = "Ldev/axonpack/axonpdf/AxonpdfAssets;";
};

/** A file bundled with an Android release build, which is an app resource, not a file. */
std::vector<uint8_t> readResource(jsi::Runtime &rt, const std::string &name) {
  try {
    auto cls = JAxonpdfAssets::javaClassStatic();
    auto read = cls->getStaticMethod<jni::JArrayByte(jni::alias_ref<jni::JString>)>("read");
    auto bytes = read(cls, jni::make_jstring(name));
    auto pinned = bytes->pin();
    return std::vector<uint8_t>(pinned.get(), pinned.get() + pinned.size());
  } catch (const jni::JniException &e) {
    throw jsi::JSError(rt, "Can't read " + name + ": " + e.what());
  }
}
#endif

/** A file's bytes as an ArrayBuffer; `res:<name>` is a bundled resource on Android. */
jsi::Value readFile(jsi::Runtime &rt, TurboModule &, const jsi::Value *args, size_t) {
  auto path = args[0].getString(rt).utf8(rt);
#ifdef __ANDROID__
  if (path.rfind("res:", 0) == 0) return arrayBuffer(rt, readResource(rt, path.substr(4)));
#endif
  std::ifstream file(path, std::ios::binary);
  if (!file) throw jsi::JSError(rt, "Can't read " + path + ": " + std::strerror(errno));
  std::vector<uint8_t> bytes((std::istreambuf_iterator<char>(file)), {});
  return arrayBuffer(rt, std::move(bytes));
}

/** Writes a Uint8Array to a file, or adds it to the end when `append` is true. */
jsi::Value writeFile(jsi::Runtime &rt, TurboModule &, const jsi::Value *args, size_t) {
  auto path = args[0].getString(rt).utf8(rt);
  auto view = args[1].asObject(rt);
  auto buffer = view.getPropertyAsObject(rt, "buffer").getArrayBuffer(rt);
  auto offset = static_cast<size_t>(view.getProperty(rt, "byteOffset").asNumber());
  auto len = static_cast<size_t>(view.getProperty(rt, "byteLength").asNumber());
  auto mode = std::ios::binary | (args[2].getBool() ? std::ios::app : std::ios::trunc);
  std::ofstream file(path, mode);
  file.write(reinterpret_cast<const char *>(buffer.data(rt) + offset), (std::streamsize)len);
  if (!file) throw jsi::JSError(rt, "Can't write " + path + ": " + std::strerror(errno));
  return jsi::Value::undefined();
}

} // namespace

AxonpdfModule::AxonpdfModule(std::shared_ptr<CallInvoker> jsInvoker)
    : TurboModule(kModuleName, std::move(jsInvoker)), thread(EngineThread::start()) {
  methodMap_["createEngine"] = MethodMetadata{0, createEngine};
  methodMap_["pageWidth"] = MethodMetadata{1, pageWidth};
  methodMap_["hyphenateBuiltin"] = MethodMetadata{1, hyphenateBuiltin};
  methodMap_["totalPagesMarker"] = MethodMetadata{0, totalPagesMarker};
  methodMap_["profile"] = MethodMetadata{1, profile};
  methodMap_["profileReport"] = MethodMetadata{0, profileReport};
  methodMap_["readFile"] = MethodMetadata{1, readFile};
  methodMap_["writeFile"] = MethodMetadata{3, writeFile};
}

AxonpdfModule::~AxonpdfModule() {
  {
    std::lock_guard lock(thread->mutex);
    thread->stopped = true;
  }
  thread->ready.notify_one();
}

} // namespace facebook::react
