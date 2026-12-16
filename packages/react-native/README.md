<div align="center">

# @axonpdf/react-native

**The axonpdf engine on iOS and Android, for React Native and Expo apps.**

**[Documentation](https://axonpack.dev/docs/axonpdf/react-native/)** · [Reference](https://axonpack.dev/docs/axonpdf/react-native/reference/)

[![npm version](https://img.shields.io/npm/v/@axonpdf/react-native.svg)](https://www.npmjs.com/package/@axonpdf/react-native)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://github.com/axonpack/axonpdf/blob/main/LICENSE)

</div>

You write the document with [`@axonpdf/react`](https://axonpack.dev/docs/axonpdf/react/), as you
would for Node or the browser. In a React Native app that package picks this one up, and the PDF is
laid out and written by the engine compiled for the phone, on the JS thread, with no WebAssembly.

It needs the New Architecture, and is tested with Expo SDK 58 and React Native 0.88. Expo Go can't
load native code, so use a development build.

## Install

```sh
npx expo install @axonpdf/react @axonpdf/react-native
```

In a bare React Native app, `npm install @axonpdf/react @axonpdf/react-native`, then
`cd ios && pod install`.

There is no config plugin. Run `npx expo prebuild` (or `npx expo run:ios` and
`npx expo run:android`) after installing, so the native code is linked into the app.

## Example

```tsx
import { Document, Font, Page, Text, renderToFile } from "@axonpdf/react";
import { File, Paths } from "expo-file-system";

Font.register({ family: "Lato", src: require("./assets/Lato-Regular.ttf") });

const Report = () => (
  <Document>
    <Page size="A4" style={{ padding: 40, fontFamily: "Lato" }}>
      <Text>Hello from the phone</Text>
      <Text fixed render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
    </Page>
  </Document>
);

const path = await renderToFile(<Report />, new File(Paths.document, "report.pdf").uri);
```

## Getting the PDF

| API | Gives you |
| --- | --- |
| `renderToFile(<Report />, path)` | Writes the PDF to a path or `file://` URI, page by page, and resolves with the path. |
| `renderToBuffer(<Report />)` | The whole PDF as a `Uint8Array`. |
| `pdf(<Report />).toBuffer()` | The same `Uint8Array`. |

`PDFViewer`, `PDFDownloadLink`, `BlobProvider`, `usePDF`, `renderToStream` and `renderToString`
throw in React Native. Show the file with a PDF viewer component or a share sheet instead.

## Fonts and images

`Font.register` and `<Image src>` take what they take elsewhere, plus `require()`d files:

- `require("./font.ttf")`, a file bundled with the app
- a file path or `file://` URI, for example from `expo-file-system`
- an `https://` URL
- the bytes, as a `Uint8Array`

In a release build on Android, bundled files live inside the app package, not on disk, so
`require()` can't be read there yet. Copy the file out first, for example with `expo-asset`
(`(await Asset.fromModule(require("./font.ttf")).downloadAsync()).localUri`), and pass the path.

## Without @axonpdf/react

The package also exports the engine and its file helpers, for a binding of your own:

| Export | What it does |
| --- | --- |
| `createEngine()` | An engine with the same methods as `@axonpdf/core`'s. |
| `loadPageWidth()` | A function that measures a page from its props. |
| `readFile(path)` | A file's bytes, from a path or `file://` URI. |
| `writeFile(path, bytes, append?)` | Writes bytes to a file, or adds them to its end. |
| `assetUri(require("./file"))` | Where a bundled file is. |

Every export is in the [reference](https://axonpack.dev/docs/axonpdf/react-native/reference/) and
in [REFERENCE.md](REFERENCE.md).
[`packages/react-native/example`](https://github.com/axonpack/axonpdf/tree/main/packages/react-native/example)
is an Expo app that writes a four-page report.

## License

MIT
