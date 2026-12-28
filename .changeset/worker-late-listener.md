---
'@axonpdf/react': patch
---

- A worker from `useWorker` or a plain `Worker` no longer fails its first render when the worker throws an uncaught error during it. As with `createPDFWorker`, only a worker that didn't load, or threw before `expose` ran, counts as failed to start.
- `expose` logs an uncaught error in the worker to the worker's console and keeps it from the page.
- `useWorker` watches its worker from the start, so a script that fails to load before the first render rejects that render instead of leaving it waiting.
