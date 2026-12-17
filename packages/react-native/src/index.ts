// The whole package for an app: @axonpdf/react's React Native entry, connected here to the native
// engine and the phone's files.
import { setNativeBinding } from "@axonpdf/react";

import { createEngine, loadPageWidth } from "./engine.js";
import { assetUri, readFile, writeFile } from "./files.js";

setNativeBinding({ createEngine, loadPageWidth, readFile, writeFile, assetUri });

export * from "@axonpdf/react";
export { default } from "@axonpdf/react";
export { assetUri, createEngine, loadPageWidth, readFile, writeFile };
