import Constants from "expo-constants";

const fromExtra = Constants.expoConfig?.extra as { apiBaseUrl?: string } | undefined;
const fromManifest = (Constants.manifest2?.extra as { apiBaseUrl?: string } | undefined)?.apiBaseUrl;

const resolved =
  (fromExtra?.apiBaseUrl ??
    fromManifest ??
    process.env.EXPO_PUBLIC_API_BASE_URL ??
    "http://localhost:5000").replace(/\/$/, "");

export const API_BASE_URL = resolved;
