---
'@axonpdf/core': patch
'@axonpdf/react': patch
---

- The `Engine` type lets `render`, `begin` and `pushRows` return a promise, and the components wait for it.
