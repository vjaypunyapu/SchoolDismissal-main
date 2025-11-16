import { useMemo } from "react";

export type SubdomainContext = "main" | "admin" | "school";

export interface SubdomainInfo {
  context: SubdomainContext;
  schoolSlug: string | null;
}

/**
 * Hook to detect the subdomain context
 *
 * Returns:
 * - context: "main" | "admin" | "school"
 * - schoolSlug: string | null (only set when context is "school")
 */
export function useSubdomainContext(): SubdomainInfo {
  return useMemo(() => {
    const host = window.location.hostname;
    const parts = host.split(".");

    // Development: localhost
    if (host.includes("localhost")) {
      return { context: "main", schoolSlug: null };
    }

    // Cloud Run: *.run.app
    // Treat as school context to allow access to all routes during testing
    if (host.includes(".run.app")) {
      return { context: "school", schoolSlug: "test-school" };
    }

    // Production with subdomain
    if (parts.length >= 3) {
      const subdomain = parts[0];

      // Admin portal
      if (subdomain === "app" || subdomain === "admin") {
        return { context: "admin", schoolSlug: null };
      }

      // Main domain (www)
      if (subdomain === "www" || subdomain === "api") {
        return { context: "main", schoolSlug: null };
      }

      // School subdomain
      return { context: "school", schoolSlug: subdomain };
    }

    // No subdomain - main domain
    return { context: "main", schoolSlug: null };
  }, []);
}
