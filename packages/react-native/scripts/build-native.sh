#!/usr/bin/env bash
# Builds crates/ffi for phones, into this package:
#   ios/Axonpdf.xcframework            device arm64, simulator arm64 + x86_64 (static)
#   android/jniLibs/<abi>/             libaxonpdf_ffi.so for arm64-v8a, armeabi-v7a, x86, x86_64
#   cpp/axonpdf.h                      the C header, from cbindgen
# Needs the Rust targets, llvm-tools (iOS), cargo-ndk and cbindgen (CONTRIBUTING.md, Development setup), Xcode
# for iOS and ANDROID_NDK_HOME (or an NDK in the Android SDK) for Android. `ios` or `android` builds one.
#
# Only the axonpdf_* functions are exported. The engine links its own Yoga, and React Native
# links another, so everything else stays private to the library.
set -euo pipefail

root="$(cd "$(dirname "$0")/../../.." && pwd)"
pkg="$root/packages/react-native"
target="$root/target"
which="${1:-all}"

# The functions the package calls: the same list the WebAssembly build exports.
exports=$(sed -n 's/^exports+*=,*//p' "$root/packages/core/scripts/build-wasm.sh" | tr ',' '\n' | sed 's/^_//' | sort)

# $1: a built library; fails unless it exports exactly the axonpdf_* functions above.
nm=nm
check_exports() {
  local syms found
  syms=$("$nm" -g --defined-only "$1") || { echo "$1: $nm couldn't read it" >&2; exit 1; }
  # `|| true`: no match must reach the message below, not end the script silently under pipefail.
  found=$(echo "$syms" | awk '{print $3}' | sed 's/^_//' | grep '^axonpdf_' | sort -u || true)
  if [ "$found" != "$exports" ]; then
    echo "$1: exported functions differ from build-wasm.sh (read with $nm):" >&2
    diff <(echo "$exports") <(echo "$found") >&2 || true
    exit 1
  fi
}

cargo_release() {
  cargo build --manifest-path "$root/Cargo.toml" -p axonpdf-ffi --release --target "$1"
}

mkdir -p "$pkg/cpp"
cbindgen --config "$root/crates/ffi/cbindgen.toml" "$root/crates/ffi" -o "$pkg/cpp/axonpdf.h"

if [ "$which" = all ] || [ "$which" = ios ]; then
  export IPHONEOS_DEPLOYMENT_TARGET=15.1
  # Xcode's own tools, whatever else (emsdk, Homebrew) is first on PATH.
  nm="$(xcrun -f nm)"
  # Rust's prebuilt std carries LLVM bitcode newer than Xcode's toolchain can read, and some ld -r
  # versions keep it. It's removed so the library is plain machine code for every Xcode.
  objcopy="$(rustc --print sysroot)/lib/rustlib/$(rustc -vV | sed -n 's/^host: //p')/bin/llvm-objcopy"
  [ -x "$objcopy" ] || { echo "no llvm-objcopy at $objcopy: rustup component add llvm-tools" >&2; exit 1; }
  work="$target/react-native-ios"
  rm -rf "$work" "$pkg/ios/Axonpdf.xcframework"
  mkdir -p "$work"
  # $1: rust target, $2: arch, $3: ld platform, $4: output .a. One object with only the
  # axonpdf_* symbols global, then archived again.
  single() {
    cargo_release "$1"
    xcrun ld -r -arch "$2" -platform_version "$3" "$IPHONEOS_DEPLOYMENT_TARGET" "$IPHONEOS_DEPLOYMENT_TARGET" \
      -exported_symbol '_axonpdf_*' \
      -force_load "$target/$1/release/libaxonpdf_ffi.a" -o "$work/$1.o"
    "$objcopy" --remove-section=__LLVM,__bitcode --remove-section=__LLVM,__cmdline "$work/$1.o"
    xcrun libtool -static -o "$4" "$work/$1.o"
    check_exports "$4"
  }
  mkdir -p "$work/device" "$work/simulator"
  single aarch64-apple-ios arm64 ios "$work/device/libaxonpdf.a"
  single aarch64-apple-ios-sim arm64 ios-simulator "$work/sim-arm64.a"
  single x86_64-apple-ios x86_64 ios-simulator "$work/sim-x86_64.a"
  xcrun lipo -create "$work/sim-arm64.a" "$work/sim-x86_64.a" -output "$work/simulator/libaxonpdf.a"
  mkdir -p "$work/headers"
  cp "$pkg/cpp/axonpdf.h" "$work/headers/"
  xcodebuild -create-xcframework \
    -library "$work/device/libaxonpdf.a" -headers "$work/headers" \
    -library "$work/simulator/libaxonpdf.a" -headers "$work/headers" \
    -output "$pkg/ios/Axonpdf.xcframework" >/dev/null
  echo "ios/Axonpdf.xcframework: $(du -sh "$pkg/ios/Axonpdf.xcframework" | cut -f1)"
fi

if [ "$which" = all ] || [ "$which" = android ]; then
  # The ndkVersion of the oldest React Native the package supports (0.88), not the newest NDK.
  ndk=27.1.12297006
  export ANDROID_NDK_HOME="${ANDROID_NDK_HOME:-${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}/ndk/$ndk}"
  [ -d "$ANDROID_NDK_HOME" ] || {
    echo "no Android NDK at $ANDROID_NDK_HOME: install NDK $ndk (sdkmanager \"ndk;$ndk\") or set ANDROID_NDK_HOME" >&2
    exit 1
  }
  jni="$pkg/android/jniLibs"
  rm -rf "$jni"
  # A shared library: its version script keeps everything but the axonpdf_* functions local.
  # 16 KB pages, as Android 15+ devices may use. The soname lets the app's library find it by
  # name once Android has unpacked it.
  RUSTFLAGS="-C link-arg=-Wl,-z,max-page-size=16384 -C link-arg=-Wl,-soname,libaxonpdf_ffi.so" \
    cargo ndk --manifest-path "$root/Cargo.toml" -t arm64-v8a -t armeabi-v7a -t x86 -t x86_64 -P 24 -o "$jni" \
    rustc -p axonpdf-ffi --release --crate-type cdylib
  # The NDK's nm reads every Android ABI, where a Linux host's nm may only read its own.
  nm="$(ls "$ANDROID_NDK_HOME"/toolchains/llvm/prebuilt/*/bin/llvm-nm)"
  for so in "$jni"/*/libaxonpdf_ffi.so; do check_exports "$so"; done
  echo "android/jniLibs: $(du -sh "$jni" | cut -f1)"
fi
