import type { ConfigContext, ExpoConfig } from "expo/config";

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: "School Dismissal",
  slug: "school-dismissal-mobile",
  version: "1.0.0",
  orientation: "portrait",
  icon: "../generated-icon.png",
  userInterfaceStyle: "automatic",
  splash: {
    image: "../after-wait.png",
    resizeMode: "contain",
    backgroundColor: "#0f172a"
  },
  updates: {
    fallbackToCacheTimeout: 0
  },
  assetBundlePatterns: ["**/*"],
  ios: {
    supportsTablet: true
  },
  android: {
    adaptiveIcon: {
      foregroundImage: "../generated-icon.png",
      backgroundColor: "#0f172a"
    }
  },
  web: {
    bundler: "metro",
    favicon: "../generated-icon.png"
  },
  extra: {
    apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? "http://localhost:5000"
  }
});
