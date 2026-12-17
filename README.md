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

A shipping ledger with one `<Page>` per section, rendered in Chrome on an Apple M4 on 2026-11-23,
each engine in a Web Worker. Each cell is the time to the finished PDF and the worker's peak heap.

| Pages | axonpdf 0.0.1 | react-pdf 4.9.0 |
| --- | --- | --- |
| 100 | 0.90 s, 11.6 MB | 2.8 s, 192.5 MB |
| 500 | 4.1 s, 55.9 MB | 45.8 s, 2230 MB |
| 2000 | 15.9 s, 141.6 MB | no PDF after 10 min |

With the whole ledger in one `<Page>` that wraps onto every page:

| Pages | axonpdf 0.0.1 | react-pdf 4.9.0 |
| --- | --- | --- |
| 100 | 0.86 s | 32.8 s, 560.1 MB |
| 500 | 3.9 s, 39.2 MB | no PDF after 10 min |

axonpdf's 100-page flowing render finished before the first heap sample. The
[benchmarks page](https://axonpack.dev/docs/axonpdf/benchmarks/) has the method and the Node runs. Every run is in [bench/RESULTS.md](bench/RESULTS.md), and
you can run the browser benchmark yourself at [axonpdf-demo.axonpack.dev](https://axonpdf-demo.axonpack.dev/).
Its source is [bench/live](bench/live).

Coming from react-pdf 4.9.0? The [migration guide](https://axonpack.dev/docs/axonpdf/migrate-from-react-pdf/) shows the one import to change, or the npm alias that changes nothing in your code.

## Documentation

| Page | What it covers |
| --- | --- |
| [Getting started](https://axonpack.dev/docs/axonpdf/getting-started/) | Install, a first document, Node and the browser |
| [Migrate from react-pdf](https://axonpack.dev/docs/axonpdf/migrate-from-react-pdf/) | Changing one import or adding an npm alias |
| [@axonpdf/react](https://axonpack.dev/docs/axonpdf/react/) | Components, styles, fonts, rendering, Web Workers |
| [Reference](https://axonpack.dev/docs/axonpdf/react/reference/) | Every export, prop, style key and error |
| [@axonpdf/react-native](https://axonpack.dev/docs/axonpdf/react-native/) | Rendering on the phone, in React Native and Expo apps |
| [@axonpdf/core](https://axonpack.dev/docs/axonpdf/core/) | The engine on its own, for bindings to other frameworks |

## Packages

| Package | What it is |
| --- | --- |
| [`@axonpdf/react`](packages/react) | The components and render functions, for Node and the browser. Most apps need only this. |
| [`@axonpdf/react-native`](packages/react-native) | `@axonpdf/react` for React Native and Expo apps, rendered by the engine on iOS and Android as a C++ TurboModule. Apps install only this package. |
| [`@axonpdf/core`](packages/core) | The engine as WebAssembly, for Node, browsers and Workers. |

`packages/font`, `packages/stylesheet` and `packages/types` are internal and aren't published.
`@axonpdf/react` builds in the parts it uses.

## Development setup

These steps are for macOS and Linux.

### Rust

Install Rust with [rustup](https://rustup.rs), then add the target that the WebAssembly build uses:

```sh
rustup target add wasm32-unknown-emscripten
```

For `@axonpdf/react-native`, also add the phone targets, and the tools that build for Android and
write the C header:

```sh
rustup target add aarch64-apple-ios aarch64-apple-ios-sim x86_64-apple-ios
rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
cargo install cargo-ndk cbindgen
```

The iOS build needs Xcode. The Android build needs NDK 27.1.12297006 in `$ANDROID_HOME/ndk`, or
`ANDROID_NDK_HOME` set to another NDK. The version is the `ndkVersion` of React Native 0.88, the oldest
the package supports, and moves with that minimum, not with the newest NDK.

### C++ compiler

The engine includes Yoga, a C++20 library, and compiles it during the build. On macOS, the Xcode
Command Line Tools provide the compiler (`xcode-select --install`). On Linux, install clang or a
recent GCC.

### Emscripten

Emscripten builds the engine and Yoga into one WebAssembly file for browsers and Node. The project
uses Emscripten 7.0.0, installed with emsdk. One copy can serve every checkout, so it can live
anywhere; `.tools/emsdk` inside this repo is ignored by git.

```sh
git clone https://github.com/emscripten-core/emsdk.git .tools/emsdk
cd .tools/emsdk
./emsdk install 7.0.0
./emsdk activate 7.0.0
```

Then, in each new shell, run `source .tools/emsdk/emsdk_env.sh` to put `emcc` on your `PATH`.
`./emsdk activate --permanent` does this for you, but it edits your shell profile.

### Node

Install Node 24 or newer for the JavaScript side of the project.

### Check

```sh
rustc --version
rustup target list --installed   # should include wasm32-unknown-emscripten
emcc --version
node --version
```

## Build and test

The JavaScript packages, from the repo root:

```sh
source .tools/emsdk/emsdk_env.sh
bun install
bun run build:wasm    # the engine, into packages/core/wasm
bun run build:native  # the engine for iOS and Android, into packages/react-native (optional)
bun run build         # every package's build/ folder
bun run test
bun run check-types && bun run lint && bun run format:check
```

`node parity/compare.mjs` renders each document in `fixtures/` and compares its pages with stored
reference renders (they live in the ignored `local/oracle/`; it needs poppler and qpdf).

The engine:

```sh
cargo test                                      # native
source .tools/emsdk/emsdk_env.sh
cargo test --target wasm32-unknown-emscripten   # WebAssembly, run in Node
```

The layout tests in `crates/engine/tests/yoga.rs` compare the engine with `yoga-layout` 3.2.1,
Meta's own build of the same Yoga release: every box, and every call Yoga makes to measure a leaf,
must be identical. `crates/engine/tests/fixtures/yoga.json` has one case per Yoga setting, and
`yoga-random.json` has 300 random trees from a fixed seed. After adding or changing a case in
`yoga.json`, write the expected results again:

```sh
cd parity && npm ci && npm run yoga
```

## License

[MIT](LICENSE)
