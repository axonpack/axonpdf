# @axonpdf/react-native

## 0.0.10

### Patch Changes

- Updated dependencies [40d177d]
  - @axonpdf/react@0.0.10
  - @axonpdf/core@0.0.10

## 0.0.9

### Patch Changes

- Updated dependencies [43eba89]
  - @axonpdf/core@0.0.9
  - @axonpdf/react@0.0.9

## 0.0.8

### Patch Changes

- 07b961d: - The README lists the oldest iOS and Android versions the package runs on: iOS 15.1 and Android 7.0 (API 24).
- @axonpdf/core@0.0.8
  - @axonpdf/react@0.0.8

## 0.0.7

### Patch Changes

- 7fad023: - New package `@axonpdf/react-native`: every component and render function of `@axonpdf/react`, rendered on iOS and Android by the engine as a C++ TurboModule. An app installs only this package and imports from it. It needs a development build (not Expo Go).
  - In React Native, `renderToFile(element, path)` writes the PDF page by page, and `renderToBuffer` and `pdf().toBuffer()` give a `Uint8Array`.
  - Fonts and images can be `require()`d files, file paths or `file://` URIs, in development and release builds.
- Updated dependencies [7fad023]
  - @axonpdf/core@0.0.7
  - @axonpdf/react@0.0.7
