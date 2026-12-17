<div align="center">

# axonpdf

**Create PDF files from React components, in Node, the browser, Web Workers and React Native.**

**[Documentation](https://axonpack.dev/docs/axonpdf/)** · [Getting started](https://axonpack.dev/docs/axonpdf/getting-started/) · [Reference](https://axonpack.dev/docs/axonpdf/react/reference/) · [Benchmarks](https://axonpack.dev/docs/axonpdf/benchmarks/)

[![CI](https://github.com/axonpack/axonpdf/actions/workflows/ci.yml/badge.svg)](https://github.com/axonpack/axonpdf/actions/workflows/ci.yml)
[![ci-android](https://github.com/axonpack/axonpdf/actions/workflows/ci-android.yml/badge.svg)](https://github.com/axonpack/axonpdf/actions/workflows/ci-android.yml)
[![npm version](https://img.shields.io/npm/v/@axonpdf/react.svg)](https://www.npmjs.com/package/@axonpdf/react)
[![npm version](https://img.shields.io/npm/v/@axonpdf/react-native.svg)](https://www.npmjs.com/package/@axonpdf/react-native)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

</div>

axonpdf turns React components into PDF files. It runs in Node, in browsers and Web Workers, and in
React Native and Expo apps on iOS and Android. The packages are at an early 0.0.x version, so expect
changes.

It writes each page as soon as it is finished, so documents of thousands of pages render in little
memory.

## Install

| Where it runs | Command |
| --- | --- |
| Node, browsers and Web Workers | `npm install @axonpdf/react react` |
| React Native and Expo (iOS and Android) | `npx expo install @axonpdf/react-native` |
| The engine on its own | `npm install @axonpdf/core` |

`@axonpdf/react-native` is the only package a React Native app installs. It needs the New
Architecture and a development build, so it doesn't run in Expo Go. Run `npx expo prebuild` after
installing.

Moving an existing project over? See [Migrate from react-pdf](https://axonpack.dev/docs/axonpdf/migrate-from-react-pdf/).

## Example

```tsx
import { Document, Page, Text, renderToFile } from "@axonpdf/react";

const Report = () => (
  <Document title="Hello">
    <Page size="A4" style={{ padding: 40 }}>
      <Text>Hello from axonpdf.</Text>
      <Text fixed render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
    </Page>
  </Document>
);

await renderToFile(<Report />, "report.pdf");
```

In a React Native or Expo app, import from `@axonpdf/react-native` instead. Nothing else changes:

```tsx
import { renderToFile } from "@axonpdf/react-native";
import { File, Paths } from "expo-file-system";

await renderToFile(<Report />, new File(Paths.document, "report.pdf").uri);
```

## Getting the PDF

`Report` is the component from the example above. `renderToFile` is one of several ways to get the PDF. In Node:

| API | Gives you |
| --- | --- |
| `renderToFile(<Report />, path)` | Writes the PDF to a file. |
| `renderToBuffer(<Report />)` | The whole PDF as a `Buffer`. |
| `renderToStream(<Report />)` | A stream that sends each page as soon as it is laid out, for example straight into an HTTP response. |

In the browser, and in Node:

| API | Gives you |
| --- | --- |
| `pdf(<Report />).toBlob()` | A `Blob` to upload, store or open. |
| `pdf(<Report />).toBuffer()` | A stream of the PDF's bytes. |
| `<PDFDownloadLink document={<Report />} fileName="report.pdf">` | A link that downloads the PDF. |
| `<PDFViewer><Report /></PDFViewer>` | The PDF shown in the page. |
| `<BlobProvider document={<Report />}>` and `usePDF({ document: <Report /> })` | The `blob`, a `url`, `loading` and `error`, to build your own preview or download button. |

```tsx
import { PDFDownloadLink } from "@axonpdf/react";

export function DownloadButton() {
  return (
    <PDFDownloadLink document={<Report />} fileName="report.pdf">
      {({ loading }) => (loading ? "Preparing…" : "Download PDF")}
    </PDFDownloadLink>
  );
}
```

In React Native, `@axonpdf/react-native` has `renderToFile` (writes the file and resolves with its path),
`renderToBuffer` and `pdf(<Report />).toBuffer()`, the last two giving a `Uint8Array`. `PDFViewer`,
`PDFDownloadLink`, `BlobProvider`, `usePDF` and `renderToStream` throw there; show the file with a
PDF viewer component or a share sheet.

[Rendering](https://axonpack.dev/docs/axonpdf/react/rendering/) has every option and return type,
streaming from a server, and updating a document after it has rendered.

## Features

- [Components](https://axonpack.dev/docs/axonpdf/react/components/) for pages, text, links, images, SVG, canvas and form fields, styled with [flexbox and CSS-like styles](https://axonpack.dev/docs/axonpdf/react/styling/).
- [Streams and files](https://axonpack.dev/docs/axonpdf/react/rendering/) that get each page as soon as it is laid out.
- [Long documents](https://axonpack.dev/docs/axonpdf/react/long-documents/) with `<Rows>`, which reads an array or an async iterable such as a database cursor in batches.
- [Page numbers, tables and page bands](https://axonpack.dev/docs/axonpdf/react/extras/): `PageNumber`, `PageCount`, tables with a repeating header, and a header and footer on every page.
- [Rendering in a Web Worker](https://axonpack.dev/docs/axonpdf/react/web-worker/), so the page stays responsive.
- [React Native and Expo](https://axonpack.dev/docs/axonpdf/react-native/): the same components, rendered by the engine compiled for iOS and Android.
- [Passwords, PDF/A and forms](https://axonpack.dev/docs/axonpdf/react/security-and-archiving/) for protected and archival documents.
- A [profiler](https://axonpack.dev/docs/axonpdf/react/profiling/) for slow renders.

## Benchmarks

Measured at 0.0.1, in Chrome on an Apple M4 on 2026-11-23, each engine in a Web Worker, on a
shipping ledger with one `<Page>` per section. The time is to the finished PDF.

| Pages | axonpdf | react-pdf 4.9.0 |
| --- | --- | --- |
| 500 | 4.1 s, 55.9 MB peak heap | 45.8 s, 2230 MB peak heap |
| 2000 | 15.9 s, 141.6 MB peak heap | no PDF after 10 min |

The [benchmarks page](https://axonpack.dev/docs/axonpdf/benchmarks/) has the method, the 100-page
and flowing-page runs and the Node runs. Every run is in [bench/RESULTS.md](bench/RESULTS.md), and
you can run the browser benchmark yourself at [axonpdf-demo.axonpack.dev](https://axonpdf-demo.axonpack.dev/).

## Packages

| Package | What it is | Runs on |
| --- | --- | --- |
| [`@axonpdf/react`](packages/react) ([docs](https://axonpack.dev/docs/axonpdf/react/)) | The components and render functions. Most web and Node apps need only this. | Node, browsers, Web Workers |
| [`@axonpdf/react-native`](packages/react-native) ([docs](https://axonpack.dev/docs/axonpdf/react-native/)) | `@axonpdf/react` for React Native and Expo, rendered by the engine on the phone as a C++ TurboModule. Apps install only this package. | iOS and Android, in development builds |
| [`@axonpdf/core`](packages/core) ([docs](https://axonpack.dev/docs/axonpdf/core/)) | The engine as WebAssembly, for bindings to other frameworks. | Node, browsers, Workers |

`packages/font`, `packages/stylesheet` and `packages/types` are internal and aren't published.
`@axonpdf/react` builds in the parts it uses.

The engine is written in Rust and uses Yoga for flexbox. It is compiled to WebAssembly for Node and
browsers, and to native code for iOS and Android.

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) has the Rust, Emscripten and Node setup, and how to build and test the packages and the engine.

## License

[MIT](LICENSE). Third-party code that axonpdf includes, Yoga and the Adobe font metrics, is listed in [NOTICE](NOTICE).
