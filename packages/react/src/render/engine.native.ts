// The engine for React Native. This package has none there: @axonpdf/react-native hands over its
// native engine and file functions through setNativeBinding when it loads, so nothing here
// imports it.
import type { createEngine as Create, loadPageWidth as Load } from "@axonpdf/core";

/** What @axonpdf/react-native gives the React Native entry: the engine and the phone's files. */
export interface NativeBinding {
  createEngine: typeof Create;
  loadPageWidth: typeof Load;
  readFile(path: string): Uint8Array;
  writeFile(path: string, bytes: Uint8Array, append?: boolean): void;
  assetUri(asset: number): string;
}

let bound: NativeBinding | undefined;

/** Connects the React Native entry to the phone. @axonpdf/react-native calls it; apps don't. */
export function setNativeBinding(binding: NativeBinding): void {
  bound = binding;
}

export function nativeBinding(): NativeBinding {
  if (!bound) {
    throw new Error(
      "@axonpdf/react doesn't render in React Native on its own: install @axonpdf/react-native and import from it.",
    );
  }
  return bound;
}

export const createEngine: typeof Create = () => nativeBinding().createEngine();
export const loadPageWidth: typeof Load = () => nativeBinding().loadPageWidth();
