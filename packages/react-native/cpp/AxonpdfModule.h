#pragma once

#include <ReactCommon/TurboModule.h>

namespace facebook::react {

/**
 * The engine's C ABI (`axonpdf.h`) for JavaScript, over JSI. Every method runs synchronously on
 * the JS thread, and the engine calls back into JS (render, paint, hyphenation, rows, output) in
 * the same call. `src/engine.ts` wraps it as the `Engine` the components use.
 */
class AxonpdfModule : public TurboModule {
 public:
  static constexpr auto kModuleName = "Axonpdf";
  explicit AxonpdfModule(std::shared_ptr<CallInvoker> jsInvoker);
};

} // namespace facebook::react
