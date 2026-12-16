import type { ReactElement } from "react";

import type * as dom from "./api.browser.js";
import { bufferSink } from "./native/buffer-sink.js";
import type * as node from "./node/render-to.js";
import { pdf as sharedPdf, type PDFInstance } from "./pdf.js";
import { platform } from "./platform.js";
import { nativeBinding } from "./render/engine.native.js";
import { runProfile } from "./profile/run-profile.js";
import { environmentError } from "./shared.js";
import type { DocumentProps } from "./types/props.type.js";

platform.readFile = async (path) => nativeBinding().readFile(path);
platform.asset = (asset) => nativeBinding().assetUri(asset);
platform.sink = bufferSink;

export * from "./shared.js";
export * from "./native/render-to.js";
export { setNativeBinding, type NativeBinding } from "./render/engine.native.js";

/** A document to render; in React Native `toBuffer` gives the whole PDF as bytes. */
export type NativePDFInstance = Omit<PDFInstance, "toBuffer" | "toBlob"> & {
  toBuffer(): Promise<Uint8Array>;
};
export const pdf = sharedPdf as unknown as (
  initialValue?: ReactElement<DocumentProps>,
) => NativePDFInstance;

/** Renders the document to nothing and reports where the time went. */
export const profile = (element: Parameters<typeof runProfile>[0]) => runProfile(element);

export type {
  BlobProviderParams,
  BlobProviderProps,
  PDFDownloadLinkProps,
  PDFViewerProps,
  UsePDFInstance,
} from "./api.browser.js";

const where = "in React Native";
export const usePDF = environmentError("usePDF", "web", where) as typeof dom.usePDF;
export const PDFViewer = environmentError("PDFViewer", "web", where) as typeof dom.PDFViewer;
export const PDFDownloadLink = environmentError(
  "PDFDownloadLink",
  "web",
  where,
) as unknown as typeof dom.PDFDownloadLink;
export const BlobProvider = environmentError(
  "BlobProvider",
  "web",
  where,
) as typeof dom.BlobProvider;
export const renderToStream = environmentError(
  "renderToStream",
  "Node",
  where,
) as typeof node.renderToStream;
export const renderToString = environmentError(
  "renderToString",
  "Node",
  where,
) as typeof node.renderToString;
