#!/bin/bash

# Complete the GCP deployment after build finishes
# Run this script once the Cloud Build completes

set -e

echo "=========================================="
echo "Completing GCP Deployment"
echo "=========================================="
echo ""

# Configuration (from previous steps)
PROJECT_ID="school-dismissal-1762519982"
REGION="us-central1"
SERVICE_NAME="school-dismissal"
DB_PASSWORD="test123456"
IMAGE_URL="us-central1-docker.pkg.dev/school-dismissal-1762519982/school-dismissal-repo/school-dismissal:latest"

# Get database connection name
DB_CONNECTION_NAME=$(/usr/local/share/google-cloud-sdk/bin/gcloud sql instances describe school-dismissal-db --format="value(connectionName)")
DATABASE_URL="postgresql://postgres:$DB_PASSWORD@localhost/school_dismissal?host=/cloudsql/$DB_CONNECTION_NAME"

echo "Project: $PROJECT_ID"
echo "Database: $DB_CONNECTION_NAME"
echo ""

# Step 1: Create secrets
echo "Step 1: Creating secrets..."
SESSION_SECRET=$(openssl rand -base64 64)

echo -n "$DATABASE_URL" | /usr/local/share/google-cloud-sdk/bin/gcloud secrets create DATABASE_URL --data-file=- --replication-policy=automatic 2>/dev/null || echo "SECRET exists, updating..." && echo -n "$DATABASE_URL" | /usr/local/share/google-cloud-sdk/bin/gcloud secrets versions add DATABASE_URL --data-file=-

echo -n "$SESSION_SECRET" | /usr/local/share/google-cloud-sdk/bin/gcloud secrets create SESSION_SECRET --data-file=- --replication-policy=automatic 2>/dev/null || echo "SECRET exists, updating..." && echo -n "$SESSION_SECRET" | /usr/local/share/google-cloud-sdk/bin/gcloud secrets versions add SESSION_SECRET --data-file=-

read -p "Enter admin email: " ADMIN_EMAIL
echo -n "$ADMIN_EMAIL" | /usr/local/share/google-cloud-sdk/bin/gcloud secrets create ADMIN_EMAILS --data-file=- --replication-policy=automatic 2>/dev/null || echo -n "$ADMIN_EMAIL" | /usr/local/share/google-cloud-sdk/bin/gcloud secrets versions add ADMIN_EMAILS --data-file=-

echo "✓ Secrets created"

# Step 2: Deploy to Cloud Run
echo ""
echo "Step 2: Deploying to Cloud Run..."

/usr/local/share/google-cloud-sdk/bin/gcloud run deploy $SERVICE_NAME \
  --image=$IMAGE_URL \
  --platform=managed \
  --region=$REGION \
  --allow-unauthenticated \
  --memory=1Gi \
  --cpu=1 \
  --min-instances=0 \
  --max-instances=10 \
  --timeout=300 \
  --add-cloudsql-instances=$DB_CONNECTION_NAME \
  --set-env-vars="NODE_ENV=production,EMAIL_FROM=School Dismissal <noreply@example.com>" \
  --set-secrets="DATABASE_URL=DATABASE_URL:latest,SESSION_SECRET=SESSION_SECRET:latest,ADMIN_EMAILS=ADMIN_EMAILS:latest" \
  --ingress=all \
  --cpu-throttling

# Step 3: Get URL
SERVICE_URL=$(/usr/local/share/google-cloud-sdk/bin/gcloud run services describe $SERVICE_NAME --region=$REGION --format="value(status.url)")

echo ""
echo "=========================================="
echo "Deployment Complete! 🎉"
echo "=========================================="
echo ""
echo "Your app is live at: $SERVICE_URL"
echo ""
echo "Next steps:"
echo "1. Visit $SERVICE_URL"
echo "2. Run database migrations (see below)"
echo ""
echo "To run migrations:"
echo "  npm run db:push"
echo "  (You may need to use Cloud Shell or Cloud SQL Proxy)"
echo ""

# Save config
cat > deployment-complete.env <<EOF
PROJECT_ID=$PROJECT_ID
SERVICE_URL=$SERVICE_URL
DB_CONNECTION_NAME=$DB_CONNECTION_NAME
DATABASE_URL=$DATABASE_URL
ADMIN_EMAIL=$ADMIN_EMAIL
EOF

echo "Configuration saved to deployment-complete.env"
