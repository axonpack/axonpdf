#pragma once

#include <ReactCommon/TurboModule.h>

namespace facebook::react {

struct EngineThread;

/**
 * The engine's C ABI (`axonpdf.h`) for JavaScript, over JSI. The engine runs on a thread of its
 * own, so a render doesn't block the JS thread: `render`, `begin` and `pushRows` return promises,
 * and when the engine calls back into JS (render, paint, hyphenation, rows, output) it waits for
 * the JS thread to answer. `src/engine.ts` wraps it as the `Engine` the components use.
 */
class AxonpdfModule : public TurboModule {
 public:
  static constexpr auto kModuleName = "Axonpdf";
  explicit AxonpdfModule(std::shared_ptr<CallInvoker> jsInvoker);
  ~AxonpdfModule() override;

  std::shared_ptr<CallInvoker> js() const { return jsInvoker_; }
  /** Every engine call runs here, in order: the engine keeps per-thread state. */
  std::shared_ptr<EngineThread> thread;
};

} // namespace facebook::react
