# @axonpdf/react

## 0.0.8

### Patch Changes

- @axonpdf/core@0.0.8

## 0.0.7

### Patch Changes

- 7fad023: - New package `@axonpdf/react-native`: every component and render function of `@axonpdf/react`, rendered on iOS and Android by the engine as a C++ TurboModule. An app installs only this package and imports from it. It needs a development build (not Expo Go).
  - In React Native, `renderToFile(element, path)` writes the PDF page by page, and `renderToBuffer` and `pdf().toBuffer()` give a `Uint8Array`.
  - Fonts and images can be `require()`d files, file paths or `file://` URIs, in development and release builds.
- Updated dependencies [7fad023]
  - @axonpdf/core@0.0.7

## 0.0.6

### Patch Changes

- 0c20b45: A Next.js app built with webpack (`next build`) compiles with `@axonpdf/react` again. The build stopped on a React internal that React 19 doesn't export.
- 74b4dbc: `usePDF`, `PDFViewer`, `PDFDownloadLink` and `BlobProvider` no longer log "The root element must be a <Document>" under React StrictMode in development. The render thrown away by StrictMode's extra mount stays quiet.
- 2a68a29: A Web Worker bundled by Turbopack (`next dev --turbopack`, `next build --turbopack`) finds `axonpdf.wasm` and renders. Before, it stayed on loading.
- Updated dependencies [0c20b45]
- Updated dependencies [74b4dbc]
- Updated dependencies [2a68a29]
  - @axonpdf/core@0.0.6

## 0.0.5

### Patch Changes

- cf8fe66: The README links the browser benchmark at axonpdf-demo.axonpack.dev.
- Updated dependencies [cf8fe66]
  - @axonpdf/core@0.0.5

## 0.0.4

### Patch Changes

- 327d2c6: The `@axonpdf/react` README lists every way to get the PDF (file, buffer, stream, blob, download link, viewer, `BlobProvider`, `usePDF`), links to the Rendering docs, and shows the browser benchmark.
- Updated dependencies [327d2c6]
  - @axonpdf/core@0.0.4

## 0.0.3

### Patch Changes

- 5314daf: Rewrite the package READMEs: a short first example, a `.js` worker example with a link to the Web Worker guide, and links to the docs.
- Updated dependencies [5314daf]
  - @axonpdf/core@0.0.3

## 0.0.2

### Patch Changes

- 31302db: Add `usePDFWorker` and `useWorker` to `@axonpdf/react/worker`, and a `worker` prop on `PDFViewer`, `PDFDownloadLink` and `BlobProvider`, so a page can render in a Web Worker without calling `renderInWorker` itself. Both packages now ship their changelog and link to the axonpdf docs.
- Updated dependencies [31302db]
  - @axonpdf/core@0.0.2

## 0.0.1

### Patch Changes

- e57fd9f: First release of axonpdf: the PDF engine and the React renderer.
- Updated dependencies [e57fd9f]
  - @axonpdf/core@0.0.1
