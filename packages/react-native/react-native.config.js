// A C++ TurboModule with no Java: autolinking adds android/CMakeLists.txt to the app's build and
// registers AxonpdfModule by its kModuleName.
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
