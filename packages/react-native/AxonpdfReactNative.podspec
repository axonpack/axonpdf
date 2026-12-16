require "json"

package = JSON.parse(File.read(File.join(__dir__, "package.json")))

Pod::Spec.new do |s|
  s.name         = "AxonpdfReactNative"
  s.version      = package["version"]
  s.summary      = package["description"]
  s.homepage     = package["homepage"]
  s.license      = package["license"]
  s.authors      = package["author"]
  s.platforms    = { :ios => "15.1" }
  s.source       = { :git => "https://github.com/axonpack/axonpdf.git", :tag => "#{s.version}" }

  s.source_files = "ios/*.{h,mm}", "cpp/*.{h,cpp}"
  s.private_header_files = "cpp/axonpdf.h"
  # The engine, built by scripts/build-native.sh.
  s.vendored_frameworks = "ios/Axonpdf.xcframework"

  install_modules_dependencies(s)
end
