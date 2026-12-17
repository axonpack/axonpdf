// A C++ TurboModule: autolinking adds android/CMakeLists.txt to the app's build and registers
// AxonpdfModule by its kModuleName. android/build.gradle only adds the Java asset reader.
module.exports = {
  dependency: {
    platforms: {
      android: {
        cxxModuleCMakeListsModuleName: "react_native_axonpdf",
        cxxModuleCMakeListsPath: "CMakeLists.txt",
        cxxModuleHeaderName: "AxonpdfModule",
      },
    },
  },
};
