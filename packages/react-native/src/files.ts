import { Image } from "react-native";

import { native } from "./module.js";

/** A path from a path or a `file://` URI, as Expo's file APIs give them. */
const filePath = (path: string) => (path.startsWith("file://") ? decodeURI(path.slice(7)) : path);

/** A file's bytes, from a path or a `file://` URI. */
export const readFile = (path: string) => new Uint8Array(native().readFile(filePath(path)));

/** Writes the bytes to a path or `file://` URI, replacing the file, or adding to its end with `append`. */
export const writeFile = (path: string, bytes: Uint8Array, append = false) =>
  native().writeFile(filePath(path), bytes, append);

/** Where a bundled asset (`require("./font.ttf")`) is: Metro's URL in development, a file in a
 * release build. */
export function assetUri(asset: number): string {
  const source = Image.resolveAssetSource(asset);
  if (!source) throw new Error(`No bundled asset with id ${asset}`);
  return source.uri;
}
