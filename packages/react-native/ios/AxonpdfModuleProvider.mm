#import <Foundation/Foundation.h>
#import <ReactCommon/RCTTurboModule.h>

#import "AxonpdfModule.h"

/** Hands React Native the C++ module; `codegenConfig.ios.modulesProvider` names this class. */
@interface AxonpdfModuleProvider : NSObject <RCTModuleProvider>
@end

@implementation AxonpdfModuleProvider

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::AxonpdfModule>(params.jsInvoker);
}

@end
