import { TurboModuleRegistry } from "react-native";

/** `{status, id}`: 1 when the engine needs the next batch of the `Rows` with `id`, 0 when the
 * file is complete, -1 when it failed. */
export interface Step {
  status: number;
  id: number;
}

/** The engine's calls each take the JS functions the engine calls back during that call. */
export interface NativeEngine {
  addFont(family: string, weight: number, italic: boolean, bytes: Uint8Array): number;
  addImage(id: number, bytes: Uint8Array): number;
  render(json: string, onChunk: (chunk: ArrayBuffer) => void, callbacks: object): number;
  begin(json: string, onChunk: (chunk: ArrayBuffer) => void, callbacks: object): Step;
  pushRows(
    id: number,
    json: string,
    onChunk: (chunk: ArrayBuffer) => void,
    callbacks: object,
  ): Step;
  pages(): string;
  lastError(): string | null;
  free(): void;
}

/** The C++ TurboModule (`cpp/AxonpdfModule.cpp`). */
interface NativeAxonpdf {
  createEngine(): NativeEngine;
  pageWidth(propsJson: string): number;
  hyphenateBuiltin(word: string): string;
  totalPagesMarker(): string;
  profile(on: boolean): void;
  profileReport(): string;
  readFile(path: string): ArrayBuffer;
  writeFile(path: string, bytes: Uint8Array, append: boolean): void;
}

let loaded: NativeAxonpdf | undefined;

/** The native module, looked up on first use. */
export const native = () => (loaded ??= TurboModuleRegistry.getEnforcing<NativeAxonpdf>("Axonpdf"));
