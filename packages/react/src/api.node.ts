import { readFile } from "node:fs/promises";
import { createElement, type ComponentType } from "react";

import type * as dom from "./api.browser.js";
import { BlobProvider as WebBlobProvider } from "./dom/blob-provider.js";
import { PDFDownloadLink as WebPDFDownloadLink } from "./dom/pdf-download-link.js";
import { PDFViewer as WebPDFViewer } from "./dom/pdf-viewer.js";
import { cpuSampler } from "./node/cpu-sampler.js";
import { nodeSink } from "./node/node-sink.js";
import { platform } from "./platform.js";
import { runProfile } from "./profile/run-profile.js";
import { environmentError } from "./shared.js";

platform.readFile = async (path) =>
  new Uint8Array(await readFile(path.startsWith("file:") ? new URL(path) : path));
platform.sink = nodeSink;

export * from "./shared.js";
export { pdf } from "./pdf.js";
export * from "./node/render-to.js";

/**
 * Renders the document to nothing and reports where the time went: React, the tree, assets and
 * the engine's phases, each page, peak memory, and the CPU by package and function.
 */
export const profile = (element: Parameters<typeof runProfile>[0]) =>
  runProfile(element, cpuSampler());
export type {
  BlobProviderParams,
  BlobProviderProps,
  PDFDownloadLinkProps,
  PDFViewerProps,
  UsePDFInstance,
} from "./api.browser.js";

/**
 * Given a `worker`, the browser component, which renders only its empty first state on a server
 * (the render starts in an effect), so server rendering of a page that uses it works. Without one
 * it throws, as the other web-only APIs do.
 */
function webOnly<C extends ComponentType<any>>(name: string, Web: C): C {
  const fail = environmentError(name, "web");
  return ((props?: { worker?: unknown }) =>
    props?.worker !== undefined ? createElement(Web, props) : fail()) as unknown as C;
}

// Typed like the browser versions, so both entries share one set of types.
export const usePDF = environmentError("usePDF", "web") as typeof dom.usePDF;
export const PDFViewer = webOnly("PDFViewer", WebPDFViewer);
export const PDFDownloadLink = webOnly("PDFDownloadLink", WebPDFDownloadLink);
export const BlobProvider = webOnly("BlobProvider", WebBlobProvider);
