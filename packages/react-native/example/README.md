# @axonpdf/react-native example

An Expo app that writes a four-page report to the app's documents folder when it opens. The report
(`report.tsx`) uses a registered font and an image bundled with the app, and a fixed footer whose
`render` function prints `Page N of M` on every page. `App.tsx` shows where the file went, how long
the render took and the longest time the JS thread couldn't run a timer meanwhile, and logs the same
line.

## Run it

From the repo root, build the engine for phones and the packages first:

```sh
bun install
bun run build:native   # needs the Rust targets, llvm-tools, cargo-ndk and cbindgen (root CONTRIBUTING.md)
bun run build
d="$PWD/dist-tarballs"; mkdir -p "$d"; for p in core react react-native; do (cd packages/$p && bun pm pack --filename "$d/axonpdf-$p.tgz"); done
```

The app installs those tarballs, as an app would install the packages from npm: its
`package.json` lists only `@axonpdf/react-native`, and `overrides` points the two packages that one
depends on at their tarballs too. Then, in this folder:

```sh
npm install
npx expo run:ios       # or: npx expo run:android
```

It needs a development build: Expo Go can't load the engine. After packing again, run
`rm -rf node_modules/@axonpdf package-lock.json && npm install`.

The file is `report.pdf` in the app's documents folder. On the iOS simulator,
`xcrun simctl get_app_container booted dev.axonpack.axonpdf.example data` gives the folder that
holds `Documents/`. On Android, `adb exec-out run-as dev.axonpack.axonpdf.example cat files/report.pdf > report.pdf`.
