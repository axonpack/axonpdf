import { appendFileSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createEngine, loadPageWidth } from "@axonpdf/core";
import { describe, expect, it } from "vitest";

import pkg from "../../package.json" with { type: "json" };

// What @axonpdf/react-native binds, with Node's file system and the WebAssembly engine in place of
// the phone's (`#engine` resolves to it here, without the `react-native` condition).
const logo = join(import.meta.dirname, "../../example/public/logo.png");
const native = await import("../index.native.js");
const { Document, Image, Page, Text, pdf, renderToBuffer, renderToFile } = native;
const binding = {
  createEngine,
  loadPageWidth,
  readFile: (path: string) => new Uint8Array(readFileSync(path)),
  writeFile: (path: string, bytes: Uint8Array, append = false) =>
    (append ? appendFileSync : writeFileSync)(path, bytes),
  assetUri: (asset: number) => (asset === 7 ? logo : `missing-${asset}`),
};

const doc = (
  <Document>
    <Page>
      <Image src={7 as unknown as string} />
      <Text break>Second page</Text>
      <Text fixed render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
    </Page>
  </Document>
);
const text = (bytes: Uint8Array) => Buffer.from(bytes).toString("latin1");

describe("React Native entry", () => {
  it("is the react-native condition, ahead of the others", () => {
    expect(Object.keys(pkg.exports["."])[0]).toBe("react-native");
    expect(pkg.exports["."]["react-native"].default).toBe(`./${pkg["react-native"]}`);
    expect(pkg.imports["#engine"]["react-native"]).toBe("./build/render/engine.native.js");
  });

  it("asks for @axonpdf/react-native until it binds the engine", async () => {
    await expect(renderToFile(doc, "unused.pdf")).rejects.toThrow(
      "install @axonpdf/react-native and import from it",
    );
    native.setNativeBinding(binding);
  });

  it("renders to bytes, with a bundled image and the page footer", async () => {
    const bytes = await renderToBuffer(doc);
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(text(bytes).startsWith("%PDF-")).toBe(true);
    expect(text(bytes).match(/\/Type\s*\/Page\b/g)).toHaveLength(2);
    expect(text(bytes)).toContain("/Subtype /Image");
  });

  it("gives the whole PDF from pdf().toBuffer", async () => {
    const bytes = await pdf(doc).toBuffer();
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(text(bytes).trimEnd().endsWith("%%EOF")).toBe(true);
  });

  it("writes a file chunk by chunk, replacing what was there", async () => {
    const path = join(mkdtempSync(join(tmpdir(), "axonpdf-")), "out.pdf");
    writeFileSync(path, "old bytes, replaced");
    await expect(renderToFile(doc, path)).resolves.toBe(path);
    expect(readFileSync(path, "latin1").startsWith("%PDF-")).toBe(true);
  });

  it("throws the web and stream APIs' environment error", () => {
    for (const name of ["usePDF", "PDFViewer", "PDFDownloadLink", "BlobProvider"] as const) {
      expect(() => (native[name] as () => unknown)()).toThrow(
        `${name} is a web specific API. You're either using this component in React Native`,
      );
    }
    expect(() => (native.renderToStream as () => unknown)()).toThrow(
      "renderToStream is a Node specific API. You're either using this method in React Native",
    );
  });
});
