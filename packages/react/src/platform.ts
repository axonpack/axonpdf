import { webSink, type Sink } from "./live-stream.js";

/** What differs between Node, the browser and React Native. The Node and React Native entries
 * replace these at import. */
export const platform = {
  /** Reads a file path or `file:` URL. Browsers have none, so everything is fetched. */
  readFile: undefined as ((path: string) => Promise<Uint8Array>) | undefined,
  /** Where a bundled asset (`require("./font.ttf")`, a number) is, in React Native. */
  asset: undefined as ((asset: number) => string) | undefined,
  /** Where live streams go: a Node `Readable` in Node, a web `ReadableStream` here. */
  sink: webSink as () => Sink<unknown>,
};
