import type { Sink } from "../live-stream.js";

/** The chunks as one array. */
export function concat(chunks: Uint8Array[]) {
  const out = new Uint8Array(chunks.reduce((n, chunk) => n + chunk.length, 0));
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

/**
 * React Native has no stream type, so `toBuffer` gives the whole PDF: the "stream" is a promise
 * of the bytes, and the promise `toBuffer` returns takes its value.
 */
export function bufferSink(): Sink<Promise<Uint8Array>> {
  const chunks: Uint8Array[] = [];
  let resolve!: (bytes: Uint8Array) => void;
  let reject!: (error: unknown) => void;
  const stream = new Promise<Uint8Array>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return {
    stream,
    write: (chunk) => chunks.push(chunk),
    wait: async () => {},
    end: () => resolve(concat(chunks)),
    fail: reject,
  };
}
