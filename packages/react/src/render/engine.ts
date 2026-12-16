// The engine for Node, browsers and Workers. package.json `imports` maps `#engine` here, or to
// engine.native.ts under the `react-native` condition, so React Native never loads WebAssembly.
export { createEngine, loadPageWidth } from "@axonpdf/core";
