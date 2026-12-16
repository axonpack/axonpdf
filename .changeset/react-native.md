---
'@axonpdf/core': patch
'@axonpdf/react': patch
'@axonpdf/react-native': patch
---

- New package `@axonpdf/react-native`: the engine on iOS and Android, as a C++ TurboModule. It needs a development build (not Expo Go).
- `@axonpdf/react` renders in React Native apps with the same imports. Install `@axonpdf/react-native` next to it.
- In React Native, `renderToFile(element, path)` writes the PDF page by page, and `renderToBuffer` and `pdf().toBuffer()` give a `Uint8Array`.
- Fonts and images can be `require()`d files, file paths or `file://` URIs. Android release builds can't read `require()`d files yet; pass a path there.
