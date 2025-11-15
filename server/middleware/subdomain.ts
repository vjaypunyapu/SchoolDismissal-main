import type { Request, Response, NextFunction } from "express";
import { storage } from "../storage";

/**
 * Middleware to extract subdomain context and fetch relevant data
 *
 * Multi-tenant architecture:
 * - dismissify.com → Main landing page (context: "main")
 * - app.dismissify.com / admin.dismissify.com → County admin portal (context: "admin")
 * - school-slug.dismissify.com → Individual school access (context: "school")
 * - localhost:5001 → Development (context: "main")
 *
 * Examples:
 * - floris-elementary.dismissify.com → context: "school", schoolSlug: "floris-elementary"
 * - app.dismissify.com → context: "admin", schoolSlug: null
 * - dismissify.com → context: "main", schoolSlug: null
 * - www.dismissify.com → context: "main", schoolSlug: null
 */
export async function subdomainMiddleware(req: Request, res: Response, next: NextFunction) {
  const host = req.get("host") || "";

  // Extract the subdomain
  const parts = host.split(".");

  // Default context
  let context: "main" | "admin" | "school" = "main";
  let schoolSlug: string | null = null;

  // Handle different scenarios:
  if (host.includes("localhost") || host.includes(".run.app")) {
    // Development or Cloud Run - default to main context
    context = "main";
    schoolSlug = null;
  } else if (parts.length >= 3) {
    // Has a subdomain
    const subdomain = parts[0];

    // Check for admin/app subdomains
    if (subdomain === "app" || subdomain === "admin") {
      context = "admin";
      schoolSlug = null;
    }
    // Ignore www - treat as main domain
    else if (subdomain === "www" || subdomain === "api") {
      context = "main";
      schoolSlug = null;
    }
    // Assume it's a school slug
    else {
      context = "school";
      schoolSlug = subdomain;
    }
  } else {
    // No subdomain - main domain
    context = "main";
    schoolSlug = null;
  }

  // Attach context and school slug to request
  (req as any).subdomainContext = context;
  (req as any).schoolSlug = schoolSlug;

  // If we have a school slug, fetch and attach the school object
  if (schoolSlug) {
    try {
      const school = await storage.getSchoolBySlug(schoolSlug);
      (req as any).school = school || null;

      // If school not found, the context is still "school" but school object is null
      // Routes can handle this by showing a 404 or redirect
    } catch (error) {
      console.error(`Error fetching school by slug ${schoolSlug}:`, error);
      (req as any).school = null;
    }
  } else {
    (req as any).school = null;
  }

  next();
}
