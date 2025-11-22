#!/bin/bash

# Deploy PWA to Google Cloud Run
# This script builds and deploys your Progressive Web App

set -e  # Exit on error

echo "🚀 Deploying Dismissify PWA to Production"
echo "=========================================="

# Step 1: Build the application
echo ""
echo "📦 Step 1: Building application..."
npm run build

# Step 2: Check that PWA files are present
echo ""
echo "✅ Step 2: Verifying PWA files..."
if [ ! -f "dist/public/manifest.json" ]; then
  echo "❌ Error: manifest.json not found in build output!"
  exit 1
fi

if [ ! -f "dist/public/sw.js" ]; then
  echo "❌ Error: sw.js not found in build output!"
  exit 1
fi

if [ ! -f "dist/public/offline.html" ]; then
  echo "❌ Error: offline.html not found in build output!"
  exit 1
fi

echo "   ✓ manifest.json"
echo "   ✓ sw.js"
echo "   ✓ offline.html"

# Step 3: Build and upload Docker image
echo ""
echo "🐋 Step 3: Building Docker image..."
gcloud builds submit --region=us-central1

# Step 4: Deploy to Cloud Run
echo ""
echo "☁️  Step 4: Deploying to Cloud Run..."
gcloud run deploy school-dismissal \
  --region us-central1 \
  --image us-central1-docker.pkg.dev/school-dismissal-1762519982/school-dismissal-repo/school-dismissal:latest

# Step 5: Get the service URL
echo ""
echo "🌐 Step 5: Getting service URL..."
SERVICE_URL=$(gcloud run services describe school-dismissal \
  --region us-central1 \
  --format="value(status.url)")

echo ""
echo "=========================================="
echo "✅ PWA Deployment Complete!"
echo "=========================================="
echo ""
echo "🎉 Your PWA is now live at:"
echo "   $SERVICE_URL"
echo ""
echo "📱 Test PWA Installation:"
echo "   1. Open the URL on your Android phone (Chrome)"
echo "   2. Look for 'Install app' prompt"
echo "   3. Or tap menu → 'Add to Home screen'"
echo ""
echo "🖥️  Test on Desktop:"
echo "   1. Open the URL in Chrome"
echo "   2. Look for install icon in address bar"
echo "   3. Click to install as desktop app"
echo ""
echo "⚠️  Don't forget to:"
echo "   1. Generate app icons (see GENERATE_ICONS.md)"
echo "   2. Test PWA score with Lighthouse"
echo "   3. Check manifest in DevTools → Application"
echo ""
