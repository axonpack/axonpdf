# Contributing

Setup and checks for working on axonpdf.

## Development setup

These steps are for macOS and Linux.

### Rust

Install Rust with [rustup](https://rustup.rs), then add the target that the WebAssembly build uses:

```sh
rustup target add wasm32-unknown-emscripten
```

For `@axonpdf/react-native`, also add the phone targets, `llvm-tools` (the iOS build strips LLVM
bitcode with it), and the tools that build for Android and write the C header:

```sh
rustup target add aarch64-apple-ios aarch64-apple-ios-sim x86_64-apple-ios
rustup component add llvm-tools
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
