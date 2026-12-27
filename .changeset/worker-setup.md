---
'@axonpdf/core': patch
'@axonpdf/react': patch
---

- `createPDFWorker(create)` makes one worker for the whole app. It starts on the first render and every component shares it. `usePDFWorker`, `PDFViewer`, `PDFDownloadLink` and `BlobProvider` take it wherever they take a Worker.
- `expose(Report)` takes your document component directly, hooks included, and starts loading the engine as soon as the worker starts.
- When props change during a worker render, `usePDFWorker` waits for that render to end and then renders only the newest props.
- Worker props that can't be sent (functions, React elements) now fail with an error that says so.
- A worker that fails to load or throws as it starts now fails its renders with its error, and `createPDFWorker` starts a new worker for the next render. An error thrown after it started doesn't stop it.
- `PDFViewer`, `PDFDownloadLink` and `BlobProvider` given a worker render on the server, so Next.js can prerender pages that use them.
- A worker prebuilt with esbuild into `public/` can set the `axonpdf-inline-wasm` condition to get the engine inside its own file, with no `.wasm` file to copy.
