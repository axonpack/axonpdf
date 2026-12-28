import type { Callbacks, Engine } from "@axonpdf/core";

import { native, type Step } from "./module.js";

const optional = (n: number) => (n < 0 || Number.isNaN(n) ? undefined : n);

/** The engine's callbacks as the native module calls them: raw numbers in, JSON or nothing out. */
function nativeCallbacks(callbacks: Callbacks, marker: string) {
  const { render, paint, hyphenate, rows } = callbacks;
  return {
    render:
      render &&
      ((
        id: number,
        page: number,
        total: number,
        subPage: number,
        subTotal: number,
        isLast: number,
        totalPending: number,
      ) =>
        render(id, {
          pageNumber: page,
          totalPages: totalPending ? marker : optional(total),
          subPageNumber: optional(subPage),
          subPageTotalPages: optional(subTotal),
          isLast: isLast < 0 ? undefined : isLast === 1,
        })),
    paint: paint && ((id: number, w: number, h: number) => paint(id, optional(w), optional(h))),
    hyphenate,
    rows,
  };
}

/** Gives a function that measures a page: its width in points from its props (`size`,
 * `orientation`, `dpi`), NaN for a bad size. Async only to match the WebAssembly engine. */
export async function loadPageWidth(): Promise<(props: object) => number> {
  const module = native();
  return (props) => module.pageWidth(JSON.stringify(props));
}

/** Creates an engine in the native library. It renders on a thread of its own, so the JS thread
 * stays free; it calls the document's functions back on the JS thread. */
export async function createEngine(): Promise<Engine> {
  const module = native();
  const engine = module.createEngine();
  const marker = module.totalPagesMarker();
  const check = (status: number) => {
    if (status !== 0) throw new Error(engine.lastError() ?? "the engine failed");
  };
  // 1: the engine needs the rows whose id it gave; 0: done; -1: failed.
  const step = ({ status, id }: Step) => {
    if (status === 1) return id;
    check(status);
    return undefined;
  };
  const chunks = (onChunk: (chunk: Uint8Array) => void) => (chunk: ArrayBuffer) =>
    onChunk(new Uint8Array(chunk));
  let resumed: [(chunk: ArrayBuffer) => void, object] | undefined;
  const text = (source: string | (() => string)) =>
    typeof source === "function" ? source() : source;

  return {
    addFont(family, weight, italic, bytes) {
      engine.addFont(family, weight, italic, bytes);
    },
    addImage(id, bytes) {
      engine.addImage(id, bytes);
    },
    async render(treeJson, onChunk, callbacks = {}) {
      check(
        await engine.render(text(treeJson), chunks(onChunk), nativeCallbacks(callbacks, marker)),
      );
    },
    async begin(treeJson, onChunk, callbacks = {}) {
      // Kept for `pushRows`: the render goes on with the same functions.
      resumed = [chunks(onChunk), nativeCallbacks(callbacks, marker)];
      return step(await engine.begin(text(treeJson), ...resumed));
    },
    async pushRows(id, batchJson) {
      return step(await engine.pushRows(id, batchJson, ...resumed!));
    },
    hyphenateBuiltin(word) {
      return JSON.parse(module.hyphenateBuiltin(word));
    },
    profile(on) {
      module.profile(on);
    },
    profileReport() {
      return JSON.parse(module.profileReport());
    },
    pages() {
      const sizes: [number, number][] = JSON.parse(engine.pages());
      return sizes.map(([width, height]) => ({ width, height }));
    },
    memoryBytes() {
      // The native heap isn't one block to measure, as WebAssembly memory is.
      return 0;
    },
    free() {
      engine.free();
    },
  };
}
