# Quick Start - GCP Deployment

## Issue Found & Fixed

The deployment script had an issue with PostgreSQL 16 tier selection. This has been fixed!

## Current Status

Your database is being created right now. It takes **5-10 minutes**.

Check progress:
```bash
/usr/local/share/google-cloud-sdk/bin/gcloud sql operations list --instance=school-dismissal-db --limit=5
```

## Once Database is Ready

Continue with the deployment:

### Step 1: Check Database Status

```bash
/usr/local/share/google-cloud-sdk/bin/gcloud sql instances describe school-dismissal-db
```

Look for: `state: RUNNABLE`

### Step 2: Complete the Deployment Manually

Since the script had an issue, let's continue manually:

```bash
# Set these variables (use the password from the script output)
export PROJECT_ID="school-dismissal-1762519982"
export REGION="us-central1"
export DB_PASSWORD="test123456"  # Replace with actual password if different
export ADMIN_EMAIL="your-email@example.com"  # Replace with your email
```

### Step 3: Create Database

```bash
/usr/local/share/google-cloud-sdk/bin/gcloud sql databases create school_dismissal \
  --instance=school-dismissal-db
```

### Step 4: Get Database Connection

```bash
export DB_CONNECTION_NAME=$(/usr/local/share/google-cloud-sdk/bin/gcloud sql instances describe school-dismissal-db --format="value(connectionName)")
echo "Connection Name: $DB_CONNECTION_NAME"

export DATABASE_URL="postgresql://postgres:$DB_PASSWORD@localhost/school_dismissal?host=/cloudsql/$DB_CONNECTION_NAME"
echo "DATABASE_URL: $DATABASE_URL"
```

### Step 5: Create Artifact Registry

```bash
/usr/local/share/google-cloud-sdk/bin/gcloud artifacts repositories create school-dismissal-repo \
  --repository-format=docker \
  --location=$REGION \
  --description="School Dismissal container images"
```

### Step 6: Build with Cloud Build

```bash
export IMAGE_URL="$REGION-docker.pkg.dev/$PROJECT_ID/school-dismissal-repo/school-dismissal:latest"

/usr/local/share/google-cloud-sdk/bin/gcloud builds submit \
  --tag=$IMAGE_URL \
  --timeout=15m \
  .
```

This will take 3-5 minutes.

### Step 7: Create Secrets

```bash
# Generate session secret
export SESSION_SECRET=$(openssl rand -base64 64)

# Create secrets
echo -n "$DATABASE_URL" | /usr/local/share/google-cloud-sdk/bin/gcloud secrets create DATABASE_URL --data-file=- --replication-policy=automatic

echo -n "$SESSION_SECRET" | /usr/local/share/google-cloud-sdk/bin/gcloud secrets create SESSION_SECRET --data-file=- --replication-policy=automatic

echo -n "$ADMIN_EMAIL" | /usr/local/share/google-cloud-sdk/bin/gcloud secrets create ADMIN_EMAILS --data-file=- --replication-policy=automatic

# Optional: If you have these keys
# echo -n "re_YOUR_KEY" | /usr/local/share/google-cloud-sdk/bin/gcloud secrets create RESEND_API_KEY --data-file=- --replication-policy=automatic
# echo -n "YOUR_FIREBASE_KEY" | /usr/local/share/google-cloud-sdk/bin/gcloud secrets create VITE_FIREBASE_API_KEY --data-file=- --replication-policy=automatic
# echo -n "YOUR_PROJECT_ID" | /usr/local/share/google-cloud-sdk/bin/gcloud secrets create VITE_FIREBASE_PROJECT_ID --data-file=- --replication-policy=automatic
# echo -n "YOUR_APP_ID" | /usr/local/share/google-cloud-sdk/bin/gcloud secrets create VITE_FIREBASE_APP_ID --data-file=- --replication-policy=automatic
```

### Step 8: Deploy to Cloud Run

```bash
/usr/local/share/google-cloud-sdk/bin/gcloud run deploy school-dismissal \
  --image=$IMAGE_URL \
  --platform=managed \
  --region=$REGION \
  --allow-unauthenticated \
  --port=5001 \
  --memory=1Gi \
  --cpu=1 \
  --min-instances=0 \
  --max-instances=10 \
  --timeout=300 \
  --add-cloudsql-instances=$DB_CONNECTION_NAME \
  --set-env-vars="NODE_ENV=production,PORT=5001,EMAIL_FROM=School Dismissal <noreply@example.com>" \
  --set-secrets="DATABASE_URL=DATABASE_URL:latest,SESSION_SECRET=SESSION_SECRET:latest,ADMIN_EMAILS=ADMIN_EMAILS:latest" \
  --ingress=all \
  --cpu-throttling
```

### Step 9: Get Your URL

```bash
export SERVICE_URL=$(/usr/local/share/google-cloud-sdk/bin/gcloud run services describe school-dismissal --region=$REGION --format="value(status.url)")
echo ""
echo "=========================================="
echo "Your app is live!"
echo "=========================================="
echo "URL: $SERVICE_URL"
echo ""
```

### Step 10: Run Database Migrations

You have two options:

**Option A: Using Cloud Shell (Recommended)**
1. Go to https://console.cloud.google.com
2. Click "Activate Cloud Shell" (top right)
3. Run:
```bash
git clone YOUR_REPO_URL
cd SchoolDismissal-main
npm install
DATABASE_URL="YOUR_DATABASE_URL" npm run db:push
```

**Option B: Locally with Cloud SQL Proxy**
```bash
# Download proxy
curl -o cloud-sql-proxy https://storage.googleapis.com/cloud-sql-connectors/cloud-sql-proxy/v2.8.0/cloud-sql-proxy.darwin.amd64
chmod +x cloud-sql-proxy

# Start proxy
./cloud-sql-proxy $DB_CONNECTION_NAME --port=5432 &

# Run migrations
DATABASE_URL="postgresql://postgres:$DB_PASSWORD@localhost:5432/school_dismissal" npm run db:push

# Stop proxy
pkill cloud-sql-proxy
```

## Troubleshooting

### Check if gcloud is in PATH

```bash
# Add to current session
export PATH="/usr/local/share/google-cloud-sdk/bin:$PATH"

# Add permanently
echo 'export PATH="/usr/local/share/google-cloud-sdk/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### Check Database Status

```bash
/usr/local/share/google-cloud-sdk/bin/gcloud sql instances describe school-dismissal-db
```

### View Logs

```bash
/usr/local/share/google-cloud-sdk/bin/gcloud run services logs tail school-dismissal --region=us-central1
```

### Delete Everything (Start Over)

```bash
# Delete Cloud Run service
/usr/local/share/google-cloud-sdk/bin/gcloud run services delete school-dismissal --region=us-central1 --quiet

# Delete database
/usr/local/share/google-cloud-sdk/bin/gcloud sql instances delete school-dismissal-db --quiet

# Delete repository
/usr/local/share/google-cloud-sdk/bin/gcloud artifacts repositories delete school-dismissal-repo --location=us-central1 --quiet
```

## Summary

**Estimated Time:** 20-30 minutes
**Cost:** ~$7-15/month
**Your Project ID:** school-dismissal-1762519982

Once complete, your app will be live at a URL like:
`https://school-dismissal-xxxxx-uc.a.run.app`
