import type { ReactElement } from "react";

import { layoutData, mount } from "../pdf.js";
import { nativeBinding } from "../render/engine.native.js";
import type { DocumentProps } from "../types/props.type.js";
import { concat } from "./buffer-sink.js";

type Element = ReactElement<DocumentProps>;

async function renderTo(element: Element, write: (chunk: Uint8Array) => void) {
  const { documentProps, updateContainer, render } = mount(element);
  let pages;
  try {
    pages = await render(write, undefined, true);
  } finally {
    updateContainer(null);
  }
  documentProps()?.onRender?.(layoutData(pages));
}

/** The whole PDF as bytes. */
export async function renderToBuffer(element: Element): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  await renderTo(element, (chunk) => chunks.push(chunk));
  return concat(chunks);
}

/**
 * Writes the PDF to a path or `file://` URI, each chunk as the engine produces it, so memory
 * stays flat. Resolves with the path it was given.
 */
export async function renderToFile(element: Element, filePath: string): Promise<string> {
  const { writeFile } = nativeBinding();
  writeFile(filePath, new Uint8Array(0));
  await renderTo(element, (chunk) => writeFile(filePath, chunk, true));
  return filePath;
}

export const render = renderToFile;
