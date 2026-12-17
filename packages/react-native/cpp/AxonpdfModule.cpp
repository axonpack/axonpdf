#include "AxonpdfModule.h"

#include <cmath>
#include <cstring>
#include <exception>
#include <fstream>
#include <functional>
#include <iterator>
#include <optional>
#include <vector>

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

/** One engine and the JS functions of the call that is running on it. */
struct Engine {
  jsi::Runtime &rt;
  AxonpdfHandle *handle = axonpdf_new();
  bool rowsCallbackSet = false;
  std::optional<jsi::Function> onChunk;
  std::optional<jsi::Object> callbacks;
  /** A JS error can't unwind through the engine: it waits here until the call returns. */
  std::exception_ptr error;

  explicit Engine(jsi::Runtime &rt) : rt(rt) {}
  ~Engine() {
    if (handle) axonpdf_free(handle);
  }

  /** Calls `callbacks[name](args...)`; its string goes back to the engine, anything else as null. */
  template <typename... Args>
  char *call(const char *name, Args &&...args) {
    // Not JSON: after a JS error the engine stops at its next read of an answer.
    if (error) return engineString("!");
    try {
      auto fn = callbacks->getProperty(rt, name);
      if (!fn.isObject()) return nullptr;
      auto out = fn.asObject(rt).asFunction(rt).call(rt, std::forward<Args>(args)...);
      return out.isString() ? engineString(out.getString(rt).utf8(rt)) : nullptr;
    } catch (...) {
      error = std::current_exception();
      return engineString("!");
    }
  }

  /** Sets the JS functions for one engine call and clears them after; JS errors rethrow here. */
  template <typename F>
  int32_t run(const jsi::Value *chunk, const jsi::Value *fns, F &&f) {
    onChunk.reset();
    if (chunk) onChunk = chunk->asObject(rt).asFunction(rt);
    callbacks = fns && fns->isObject() ? fns->asObject(rt) : jsi::Object(rt);
    auto status = f();
    onChunk.reset();
    callbacks.reset();
    if (auto e = error) {
      error = nullptr;
      std::rethrow_exception(e);
    }
    return status;
  }
};

Engine *self(void *user) {
  return static_cast<Engine *>(user);
}

void output(void *user, const uint8_t *bytes, uintptr_t len) {
  auto e = self(user);
  if (e->error || !e->onChunk) return;
  try {
    e->onChunk->call(e->rt, arrayBuffer(e->rt, std::vector<uint8_t>(bytes, bytes + len)));
  } catch (...) {
    e->error = std::current_exception();
  }
}

char *render(void *user, uint32_t id, uint32_t page, int32_t total, int32_t subPage,
             int32_t subTotal, int32_t isLast, int32_t totalPending) {
  return self(user)->call("render", (double)id, (double)page, total, subPage, subTotal, isLast,
                          totalPending);
}

char *paint(void *user, uint32_t id, float width, float height) {
  return self(user)->call("paint", (double)id, (double)width, (double)height);
}

char *hyphenate(void *user, uint32_t id, const uint8_t *word, uintptr_t len) {
  auto e = self(user);
  return e->call("hyphenate", (double)id, jsi::String::createFromUtf8(e->rt, word, len));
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
jsi::Value createEngine(jsi::Runtime &rt, TurboModule &, const jsi::Value *, size_t) {
  auto e = std::make_shared<Engine>(rt);
  axonpdf_set_render_callback(e->handle, render, e.get());
  axonpdf_set_paint_callback(e->handle, paint, e.get());
  axonpdf_set_hyphenation_callback(e->handle, hyphenate, e.get());
  jsi::Object engine(rt);

  method(rt, engine, "addFont", 4, [e](jsi::Runtime &rt, const jsi::Value *args, size_t) {
    auto family = args[0].getString(rt).utf8(rt);
    auto [ptr, len] = engineBytes(rt, args[3]);
    // The engine takes the font bytes; the name is only borrowed.
    return jsi::Value(axonpdf_add_font(e->handle, reinterpret_cast<const uint8_t *>(family.data()),
                                       family.size(), (uint16_t)args[1].asNumber(),
                                       args[2].getBool(), ptr, len));
  });
  method(rt, engine, "addImage", 2, [e](jsi::Runtime &rt, const jsi::Value *args, size_t) {
    auto [ptr, len] = engineBytes(rt, args[1]);
    return jsi::Value(axonpdf_add_image(e->handle, (uint32_t)args[0].asNumber(), ptr, len));
  });
  method(rt, engine, "render", 3, [e](jsi::Runtime &rt, const jsi::Value *args, size_t) {
    auto [ptr, len] = engineText(args[0].getString(rt).utf8(rt));
    return jsi::Value(e->run(&args[1], &args[2], [&] {
      if (e->callbacks->getProperty(rt, "rows").isObject() && !e->rowsCallbackSet) {
        axonpdf_set_rows_callback(e->handle, rows, e.get());
        e->rowsCallbackSet = true;
      }
      // The engine takes the JSON and reads it in place.
      return axonpdf_render(e->handle, ptr, len, output, e.get());
    }));
  });
  method(rt, engine, "begin", 3, [e](jsi::Runtime &rt, const jsi::Value *args, size_t) {
    auto [ptr, len] = engineText(args[0].getString(rt).utf8(rt));
    uint32_t id = 0;
    auto status = e->run(&args[1], &args[2], [&] {
      return axonpdf_render_begin(e->handle, ptr, len, output, e.get(), &id);
    });
    return step(rt, status, id);
  });
  method(rt, engine, "pushRows", 4, [e](jsi::Runtime &rt, const jsi::Value *args, size_t) {
    auto batch = args[1].getString(rt).utf8(rt);
    uint32_t id = 0;
    auto status = e->run(&args[2], &args[3], [&] {
      return axonpdf_push_rows(e->handle, (uint32_t)args[0].asNumber(),
                               reinterpret_cast<const uint8_t *>(batch.data()), batch.size(),
                               output, e.get(), &id);
    });
    return step(rt, status, id);
  });
  method(rt, engine, "pages", 0, [e](jsi::Runtime &rt, const jsi::Value *, size_t) {
    return jsi::String::createFromUtf8(rt, takeString(axonpdf_pages(e->handle)));
  });
  method(rt, engine, "lastError", 0, [e](jsi::Runtime &rt, const jsi::Value *, size_t) {
    auto message = axonpdf_last_error(e->handle);
    return message ? jsi::Value(jsi::String::createFromUtf8(rt, message)) : jsi::Value::null();
  });
  method(rt, engine, "free", 0, [e](jsi::Runtime &, const jsi::Value *, size_t) {
    if (e->handle) axonpdf_free(e->handle);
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

jsi::Value profile(jsi::Runtime &, TurboModule &, const jsi::Value *args, size_t) {
  axonpdf_profile(args[0].getBool());
  return jsi::Value::undefined();
}

jsi::Value profileReport(jsi::Runtime &rt, TurboModule &, const jsi::Value *, size_t) {
  return jsi::String::createFromUtf8(rt, takeString(axonpdf_profile_report()));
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
    : TurboModule(kModuleName, std::move(jsInvoker)) {
  methodMap_["createEngine"] = MethodMetadata{0, createEngine};
  methodMap_["pageWidth"] = MethodMetadata{1, pageWidth};
  methodMap_["hyphenateBuiltin"] = MethodMetadata{1, hyphenateBuiltin};
  methodMap_["totalPagesMarker"] = MethodMetadata{0, totalPagesMarker};
  methodMap_["profile"] = MethodMetadata{1, profile};
  methodMap_["profileReport"] = MethodMetadata{0, profileReport};
  methodMap_["readFile"] = MethodMetadata{1, readFile};
  methodMap_["writeFile"] = MethodMetadata{3, writeFile};
}

} // namespace facebook::react
