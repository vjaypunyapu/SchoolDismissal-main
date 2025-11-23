import express, { type Express } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

export function serveStatic(app: Express) {
  const distPath = path.resolve(__dirname, "../dist/public");

  if (!fs.existsSync(distPath)) {
    throw new Error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`,
    );
  }

  // Serve static files with cache control
  app.use(express.static(distPath, {
    maxAge: 0, // Don't cache in development/testing
    etag: true,
    lastModified: true,
    setHeaders: (res, filepath) => {
      // NEVER cache HTML, JS, CSS, or service worker - always get fresh
      if (filepath.endsWith('.html') || filepath.endsWith('.js') || filepath.endsWith('.css') || filepath.endsWith('sw.js')) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
      }
    }
  }));

  // fall through to index.html if the file doesn't exist
  // IMPORTANT: Don't catch /api routes or static files - only catch client-side routes
  app.use((req, res, next) => {
    // Don't intercept API routes
    if (req.path.startsWith('/api')) {
      return next();
    }

    // Don't intercept PWA and static files
    const staticFileExtensions = ['.json', '.js', '.css', '.png', '.jpg', '.jpeg', '.gif', '.svg', '.ico', '.webp', '.html', '.xml', '.txt'];
    const hasStaticExtension = staticFileExtensions.some(ext => req.path.endsWith(ext));
    if (hasStaticExtension) {
      // Let express.static handle it, or return 404 if not found
      return next();
    }

    // For client-side routes, serve index.html with no-cache headers
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.sendFile(path.resolve(distPath, "index.html"));
  });
}
