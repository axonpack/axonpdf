<div align="center">

# @axonpdf/react

**Create PDF files with React components, in Node, the browser, Web Workers and React Native.**

**[Documentation](https://axonpack.dev/docs/axonpdf/react/)** · [Getting started](https://axonpack.dev/docs/axonpdf/getting-started/) · [Components](https://axonpack.dev/docs/axonpdf/react/components/) · [Styling](https://axonpack.dev/docs/axonpdf/react/styling/) · [Fonts](https://axonpack.dev/docs/axonpdf/react/fonts/) · [Rendering](https://axonpack.dev/docs/axonpdf/react/rendering/) · [Reference](https://axonpack.dev/docs/axonpdf/react/reference/) · [Migrate from react-pdf](https://axonpack.dev/docs/axonpdf/migrate-from-react-pdf/)

[![npm version](https://img.shields.io/npm/v/@axonpdf/react.svg)](https://www.npmjs.com/package/@axonpdf/react)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://github.com/axonpack/axonpdf/blob/main/LICENSE)

</div>

## Install

```sh
npm install @axonpdf/react react
```

React 18 and 19 are supported.

## Example

```tsx
import { Document, Page, StyleSheet, Text, View, renderToFile } from "@axonpdf/react";

const styles = StyleSheet.create({
  page: { padding: 40, fontSize: 12 },
  row: { flexDirection: "row", justifyContent: "space-between" },
});

const Invoice = () => (
  <Document title="Invoice 42">
    <Page size="A4" style={styles.page}>
      <View style={styles.row}>
        <Text>Total</Text>
        <Text>£120.00</Text>
      </View>
      <Text fixed render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
    </Page>
  </Document>
);

await renderToFile(<Invoice />, "invoice.pdf");
```

## Getting the PDF

`Invoice` is the component from the example above. `renderToFile` is one of several ways to get the PDF. In Node:

| API | Gives you |
| --- | --- |
| `renderToFile(<Invoice />, path)` | Writes the PDF to a file. |
| `renderToBuffer(<Invoice />)` | The whole PDF as a `Buffer`. |
| `renderToStream(<Invoice />)` | A stream that sends each page as soon as it is laid out, for example straight into an HTTP response. |

In the browser, and in Node:

| API | Gives you |
| --- | --- |
| `pdf(<Invoice />).toBlob()` | A `Blob` to upload, store or open. |
| `pdf(<Invoice />).toBuffer()` | A stream of the PDF's bytes. |
| `<PDFDownloadLink document={<Invoice />} fileName="invoice.pdf">` | A link that downloads the PDF. |
| `<PDFViewer><Invoice /></PDFViewer>` | The PDF shown in the page. |
| `<BlobProvider document={<Invoice />}>` and `usePDF({ document: <Invoice /> })` | The `blob`, a `url`, `loading` and `error`, to build your own preview or download button. |

```tsx
import { PDFDownloadLink } from "@axonpdf/react";

export function DownloadButton() {
  return (
    <PDFDownloadLink document={<Invoice />} fileName="invoice.pdf">
      {({ loading }) => (loading ? "Preparing…" : "Download PDF")}
    </PDFDownloadLink>
  );
}
```

[Rendering](https://axonpack.dev/docs/axonpdf/react/rendering/) has every option and return type,
streaming from a server, and updating a document after it has rendered.

[`packages/react/example`](https://github.com/axonpack/axonpdf/tree/main/packages/react/example) in the repository renders in Node and in the browser.

## In React Native and Expo

Install [`@axonpdf/react-native`](https://axonpack.dev/docs/axonpdf/react-native/) and import
from it. It has everything this package has in React Native, and renders with the engine compiled
for the phone, with no WebAssembly. It needs a development build, not Expo Go.

```sh
npx expo install @axonpdf/react-native
npx expo prebuild
```

```tsx
import { renderToFile } from "@axonpdf/react-native";
import { File, Paths } from "expo-file-system";

await renderToFile(<Invoice />, new File(Paths.document, "invoice.pdf").uri);
```

`renderToFile`, `renderToBuffer` and `pdf(<Invoice />).toBuffer()` work there; `toBuffer` gives
a `Uint8Array`. Fonts and images can be `require()`d files.

## In a Web Worker

The worker file passes your document component to `expose`. React, the layout and the PDF all run
in the worker:

```jsx
// pdf/pdf.worker.jsx
import { expose } from "@axonpdf/react/worker";
import { Report } from "./report";

expose(Report);
```

On the page, create the worker once, outside your components. Your bundler builds the worker file
and copies the engine's `.wasm` file for you:

```jsx
import { createPDFWorker, usePDFWorker } from "@axonpdf/react/worker";

const reportWorker = createPDFWorker(
  () => new Worker(new URL("./pdf/pdf.worker.jsx", import.meta.url), { type: "module" }),
);

const { url, loading } = usePDFWorker(reportWorker, { rows });
```

Under the Vite dev server, `@vitejs/plugin-react` adds fast refresh code that needs `window`, which a
worker doesn't have. Keep the worker and the components it imports in one folder, such as
`src/pdf/`, and leave that folder out of the plugin:

```ts
// vite.config.ts
export default defineConfig({
  plugins: [react({ exclude: [/\/pdf\//, /\/node_modules\//] })],
});
```

The [Web Worker page](https://axonpack.dev/docs/axonpdf/react/web-worker/) covers building a
worker without a bundler, fonts, and what props can hold.

## Benchmarks

Measured at 0.0.1, in Chrome on an Apple M4 on 2026-11-23, each engine in a Web Worker, on a
shipping ledger with one `<Page>` per section. The time is to the finished PDF.

| Pages | axonpdf | react-pdf 4.9.0 |
| --- | --- | --- |
| 500 | 4.1 s, 55.9 MB peak heap | 45.8 s, 2230 MB peak heap |
| 2000 | 15.9 s, 141.6 MB peak heap | no PDF after 10 min |

The [benchmarks page](https://axonpack.dev/docs/axonpdf/benchmarks/) has the method, the 100-page
and flowing-page runs and the Node runs. Every run is in
[bench/RESULTS.md](https://github.com/axonpack/axonpdf/blob/main/bench/RESULTS.md), and you can run
the browser benchmark yourself at [axonpdf-demo.axonpack.dev](https://axonpdf-demo.axonpack.dev/).

## License

MIT
