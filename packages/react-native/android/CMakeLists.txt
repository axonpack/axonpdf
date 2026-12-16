# The C++ module, added to the app's build by React Native's autolinking (react-native.config.js).
cmake_minimum_required(VERSION 3.13)
project(axonpdf)

# The engine, built by scripts/build-native.sh. Android packages it with the app.
add_library(axonpdf_ffi SHARED IMPORTED)
set_target_properties(axonpdf_ffi PROPERTIES
  IMPORTED_LOCATION ${CMAKE_CURRENT_SOURCE_DIR}/jniLibs/${ANDROID_ABI}/libaxonpdf_ffi.so)

add_library(react_native_axonpdf STATIC ../cpp/AxonpdfModule.cpp)
target_include_directories(react_native_axonpdf PUBLIC ../cpp)
target_compile_options(react_native_axonpdf PRIVATE -std=c++20 -fexceptions -frtti)
# jsi, reactnative and fbjni: the app build's aliases of React Native's prefab libraries.
target_link_libraries(react_native_axonpdf jsi reactnative fbjni axonpdf_ffi)
