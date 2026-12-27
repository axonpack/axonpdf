import { existsSync } from "node:fs";
import { resolve } from "node:path";

import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import pkg from "../../package.json" with { type: "json" };
import * as browser from "../index.browser.js";
import * as node from "../index.node.js";
import { createPDFWorker } from "../worker.js";

const ROOT = resolve(import.meta.dirname, "../..");
// The primitives every element name comes from, as the components' default export lists them.
const PRIMITIVES =
  "G Svg View Text Link Page Note Path Rect Line FieldSet TextInput Select Checkbox List Stop Defs Image ImageBackground Tspan Canvas Circle Ellipse Polygon Document Polyline ClipPath TextInstance Fragment LinearGradient RadialGradient Marker".split(
    " ",
  );

describe("package entries", () => {
  it("maps the Node entry to the browser one for bundlers, and both files exist", () => {
    expect(pkg.browser).toEqual({ [`./${pkg.main}`]: pkg.exports["."].browser });
    expect(pkg.exports["."]).toMatchObject({
      default: `./${pkg.main}`,
      worker: pkg.exports["."].browser,
    });
    for (const file of [pkg.main, pkg.exports["."].browser, pkg.types]) {
      expect(existsSync(resolve(ROOT, file)), file).toBe(true);
    }
  });

  it("throws the Node-only APIs' environment error in the browser entry", () => {
    for (const name of [
      "renderToStream",
      "renderToBuffer",
      "renderToString",
      "renderToFile",
      "render",
    ] as const) {
      expect(() => (browser[name] as () => unknown)()).toThrow(
        `${name} is a Node specific API. You're either using this method in a browser, or your bundler is not loading axonpdf from the appropriate web build.`,
      );
    }
  });

  it("throws the web-only APIs' environment error in the Node entry", () => {
    for (const name of ["usePDF", "PDFViewer", "PDFDownloadLink", "BlobProvider"] as const) {
      expect(() => (node[name] as () => unknown)()).toThrow(
        `${name} is a web specific API. You're either using this component on Node, or your bundler is not loading axonpdf from the appropriate web build.`,
      );
    }
  });

  it("gives the browser components in the Node entry when they're given a worker", () => {
    for (const name of ["PDFViewer", "PDFDownloadLink", "BlobProvider"] as const) {
      const render = node[name] as unknown as (props: object) => { type: unknown };
      expect(render({ worker: null, props: {} }).type, name).toBe(browser[name]);
    }
  });

  it("server-renders the Node entry's browser components given a worker, without starting it", () => {
    const create = vi.fn<() => Worker>();
    for (const worker of [null, createPDFWorker(create)]) {
      const html = renderToString(
        <>
          <node.PDFViewer worker={worker} props={{}} title="pdf" />
          <node.PDFDownloadLink worker={worker} props={{}} fileName="r.pdf">
            Download
          </node.PDFDownloadLink>
          <node.BlobProvider worker={worker} props={{}}>
            {({ loading }) => (loading ? "loading" : "waiting")}
          </node.BlobProvider>
        </>,
      );
      expect(html).toContain('<iframe title="pdf"></iframe>');
      expect(html).toContain('<a download="r.pdf">Download</a>');
      expect(html).toContain(worker ? "loading" : "waiting");
    }
    expect(create).not.toHaveBeenCalled();
  });

  it("keeps every API and primitive on the default export of both entries", () => {
    const apis = [
      "pdf",
      "Font",
      "version",
      "StyleSheet",
      "usePDF",
      "PDFViewer",
      "BlobProvider",
      "PDFDownloadLink",
      "renderToStream",
      "renderToString",
      "renderToFile",
      "render",
    ];
    for (const entry of [node, browser]) {
      for (const name of [...apis, ...PRIMITIVES]) {
        expect(entry.default, name).toHaveProperty(name, (entry as Record<string, unknown>)[name]);
      }
    }
  });
});
