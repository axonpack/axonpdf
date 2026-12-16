// The two React Native APIs this package uses, so it builds without React Native installed.
declare module "react-native" {
  export const TurboModuleRegistry: { getEnforcing<T>(name: string): T };
  export const Image: { resolveAssetSource(source: number): { uri: string } | null };
}
