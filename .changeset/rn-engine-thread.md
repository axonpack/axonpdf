---
'@axonpdf/core': patch
'@axonpdf/react': patch
'@axonpdf/react-native': patch
---

- `@axonpdf/react-native` lays out and writes the PDF on a thread of its own, so the app's JS thread stays free during a render. Your components still render on the JS thread, and the engine calls your `render`, `paint` and hyphenation functions there.
- The engine from `createEngine` in `@axonpdf/react-native` returns promises from `render`, `begin` and `pushRows`. A font or image that fails to load now rejects the next render instead of throwing from `addFont` or `addImage`.
- The `Engine` type lets `render`, `begin` and `pushRows` return a promise, and the components wait for it.
