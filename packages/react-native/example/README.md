# @axonpdf/react-native example

An Expo app that writes a four-page report to the app's documents folder when it opens. The report
(`report.tsx`) uses a registered font and an image bundled with the app, and a fixed footer whose
`render` function prints `Page N of M` on every page. `App.tsx` shows where the file went and logs
the same line.

## Run it

From the repo root, build the engine for phones and the packages first:

```sh
bun install
bun run build:native   # needs the Rust targets, cargo-ndk and cbindgen (root README)
bun run build
```

Then, in this folder:

```sh
npm install            # copies the three packages from ../.. (install-links in .npmrc)
npx expo run:ios       # or: npx expo run:android
```

It needs a development build: Expo Go can't load the engine. After changing a package, run
`rm -rf node_modules/@axonpdf && npm install` to copy it again.

The file is `report.pdf` in the app's documents folder. On the iOS simulator,
`xcrun simctl get_app_container booted dev.axonpack.axonpdf.example data` gives the folder that
holds `Documents/`. On Android, `adb exec-out run-as dev.axonpack.axonpdf.example cat files/report.pdf > report.pdf`.
