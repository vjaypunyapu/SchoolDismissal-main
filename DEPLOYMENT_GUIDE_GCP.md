# GCP Deployment Guide - School Dismissal Management System

Deploy your School Dismissal app to Google Cloud Platform using **Cloud Run** (serverless containers).

## Cost Comparison

| Platform | Monthly Cost |
|----------|--------------|
| **GCP Cloud Run** (this guide) | **$10-20** |
| AWS Lightsail | $25 |
| AWS EKS | $178 |

## Why Cloud Run?

- ✅ **Cheapest option** - Pay only for what you use
- ✅ **Serverless** - No server management
- ✅ **Auto-scaling** - Scales to zero when not used
- ✅ **Fast deployment** - Live in 10 minutes
- ✅ **Free tier** - 2 million requests/month free
- ✅ **Automatic HTTPS** - Free SSL certificates
- ✅ **Easy updates** - Single command deployment

## Free Tier Includes

- 2 million requests per month
- 360,000 GB-seconds of memory
- 180,000 vCPU-seconds
- 1 GB outbound data transfer

For a small school, you'll likely stay **mostly free** or pay just **$5-15/month**!

---

## Prerequisites

1. **Google Cloud Account** - Sign up at https://cloud.google.com (includes $300 free credit)
2. **gcloud CLI** - Installation instructions below
3. **Docker** - For building images
4. **Domain name** (optional)

### Install gcloud CLI

```bash
# macOS
brew install --cask google-cloud-sdk

# Or download from: https://cloud.google.com/sdk/docs/install

# Initialize
gcloud init

# Login
gcloud auth login

# Set up application default credentials
gcloud auth application-default login
```

---

## Architecture

```
Internet
    ↓
Cloud Load Balancer (Free SSL)
    ↓
Cloud Run (Serverless Container)
    ↓
Cloud SQL (PostgreSQL)
```

---

## Quick Deploy (Automated Script)

### Option A: One-Command Deploy

```bash
./deploy-gcp.sh
```

This will:
1. Create GCP project (or use existing)
2. Enable required APIs
3. Create Cloud SQL PostgreSQL database
4. Build and push Docker image to Container Registry
5. Deploy to Cloud Run
6. Set up secrets
7. Run database migrations
8. Give you the live URL!

**Time: ~10 minutes**

---

## Option B: Manual Step-by-Step

### Step 1: Set Up GCP Project

```bash
# Create a new project
PROJECT_ID="school-dismissal-$(date +%s)"
gcloud projects create $PROJECT_ID --name="School Dismissal"

# Set as active project
gcloud config set project $PROJECT_ID

# Enable billing (required)
# Go to: https://console.cloud.google.com/billing
# Link billing account to your project

# Enable required APIs
gcloud services enable \
  run.googleapis.com \
  sql-component.googleapis.com \
  sqladmin.googleapis.com \
  artifactregistry.googleapis.com \
  secretmanager.googleapis.com \
  cloudresourcemanager.googleapis.com

echo "Project ID: $PROJECT_ID"
```

### Step 2: Create Cloud SQL Database

```bash
# Set region (choose closest to your users)
REGION="us-central1"  # Options: us-central1, us-east1, europe-west1, asia-southeast1

# Generate database password
DB_PASSWORD=$(openssl rand -base64 32 | tr -d "=+/" | cut -c1-25)
echo "Database Password (SAVE THIS): $DB_PASSWORD"

# Create Cloud SQL instance (takes 5-10 minutes)
gcloud sql instances create school-dismissal-db \
  --database-version=POSTGRES_16 \
  --tier=db-f1-micro \
  --region=$REGION \
  --storage-type=SSD \
  --storage-size=10GB \
  --storage-auto-increase \
  --backup-start-time=03:00 \
  --enable-bin-log \
  --retained-backups-count=7 \
  --root-password="$DB_PASSWORD"

echo "Creating database (this takes 5-10 minutes)..."

# Wait for database to be ready
gcloud sql operations list --instance=school-dismissal-db --filter="status=RUNNING" --format="value(name)" | while read operation; do
  gcloud sql operations wait $operation --project=$PROJECT_ID
done

# Create database
gcloud sql databases create school_dismissal --instance=school-dismissal-db

# Get connection name
DB_CONNECTION_NAME=$(gcloud sql instances describe school-dismissal-db --format="value(connectionName)")
echo "Database Connection Name: $DB_CONNECTION_NAME"

# Construct DATABASE_URL
DATABASE_URL="postgresql://postgres:$DB_PASSWORD@localhost:5432/school_dismissal?host=/cloudsql/$DB_CONNECTION_NAME"
echo "DATABASE_URL: $DATABASE_URL"
```

### Step 3: Set Up Artifact Registry

```bash
# Create repository for Docker images
gcloud artifacts repositories create school-dismissal-repo \
  --repository-format=docker \
  --location=$REGION \
  --description="School Dismissal container images"

# Configure Docker authentication
gcloud auth configure-docker $REGION-docker.pkg.dev

echo "Artifact Registry created"
```

### Step 4: Build and Push Docker Image

```bash
# Build the image
docker build -t school-dismissal:latest .

# Tag for GCP
IMAGE_URL="$REGION-docker.pkg.dev/$PROJECT_ID/school-dismissal-repo/school-dismissal:latest"
docker tag school-dismissal:latest $IMAGE_URL

# Push to Artifact Registry
docker push $IMAGE_URL

echo "Image pushed: $IMAGE_URL"
```

### Step 5: Create Secrets

```bash
# Generate session secret
SESSION_SECRET=$(openssl rand -base64 64)

# Create secrets in Secret Manager
echo -n "$DATABASE_URL" | gcloud secrets create DATABASE_URL --data-file=-
echo -n "$SESSION_SECRET" | gcloud secrets create SESSION_SECRET --data-file=-
echo -n "admin@yourschool.edu" | gcloud secrets create ADMIN_EMAILS --data-file=-

# If you have these keys, create secrets for them:
# echo -n "re_YOUR_KEY" | gcloud secrets create RESEND_API_KEY --data-file=-
# echo -n "YOUR_FIREBASE_KEY" | gcloud secrets create VITE_FIREBASE_API_KEY --data-file=-
# echo -n "YOUR_PROJECT_ID" | gcloud secrets create VITE_FIREBASE_PROJECT_ID --data-file=-
# echo -n "YOUR_APP_ID" | gcloud secrets create VITE_FIREBASE_APP_ID --data-file=-

echo "Secrets created"
```

### Step 6: Deploy to Cloud Run

```bash
# Deploy the service
gcloud run deploy school-dismissal \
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

# Get service URL
SERVICE_URL=$(gcloud run services describe school-dismissal --region=$REGION --format="value(status.url)")

echo ""
echo "=========================================="
echo "Deployment Complete!"
echo "=========================================="
echo "Your app is live at: $SERVICE_URL"
```

### Step 7: Run Database Migrations

```bash
# Option 1: Use Cloud Shell
# 1. Go to: https://console.cloud.google.com
# 2. Click "Activate Cloud Shell" (top right)
# 3. Run:
git clone YOUR_REPO_URL
cd SchoolDismissal-main
npm install
DATABASE_URL="$DATABASE_URL" npm run db:push

# Option 2: Use Cloud Run Jobs
gcloud run jobs create school-dismissal-migration \
  --image=$IMAGE_URL \
  --region=$REGION \
  --add-cloudsql-instances=$DB_CONNECTION_NAME \
  --set-secrets="DATABASE_URL=DATABASE_URL:latest" \
  --task-timeout=5m \
  --command="npm" \
  --args="run,db:push"

# Execute the migration job
gcloud run jobs execute school-dismissal-migration --region=$REGION --wait
```

### Step 8: Set Up Custom Domain (Optional)

```bash
# Map custom domain
gcloud run domain-mappings create \
  --service=school-dismissal \
  --domain=school.yourdomain.com \
  --region=$REGION

# Follow instructions to add DNS records
# Cloud Run will automatically provision SSL certificate
```

---

## Quick Deploy Script

I've created `deploy-gcp.sh` that automates everything above. Just run:

```bash
./deploy-gcp.sh
```

---

## Cost Breakdown

### Cloud Run Pricing (Pay per use)
- **vCPU**: $0.00002400 per vCPU-second
- **Memory**: $0.00000250 per GB-second
- **Requests**: $0.40 per million requests
- **Free tier**: 2 million requests/month

**Example costs for small school:**
- 10,000 requests/month
- 0.5 vCPU, 1 GB RAM
- Average request duration: 500ms

**Cost**: ~$2-5/month (mostly free tier!)

### Cloud SQL Pricing
- **db-f1-micro**: ~$7/month (shared vCPU, 0.6 GB RAM, 10 GB storage)
- **db-g1-small**: ~$25/month (1 vCPU, 1.7 GB RAM, 10 GB storage)
- **Backups**: $0.08 per GB-month

**Recommended**: db-f1-micro for small schools = **$7/month**

### Total Monthly Cost

| Usage Level | Cloud Run | Cloud SQL | Total |
|-------------|-----------|-----------|-------|
| **Very Light** (<5k requests/mo) | $0 (free tier) | $7 | **$7** |
| **Light** (10k requests/mo) | $2 | $7 | **$9** |
| **Medium** (50k requests/mo) | $5 | $7 | **$12** |
| **Heavy** (200k requests/mo) | $10 | $25 | **$35** |

**Most small schools will pay $7-12/month!**

---

## Management & Operations

### View Logs

```bash
# View Cloud Run logs
gcloud run services logs read school-dismissal --region=$REGION --limit=50

# Follow logs in real-time
gcloud run services logs tail school-dismissal --region=$REGION

# View Cloud SQL logs
gcloud sql operations list --instance=school-dismissal-db
```

### Update Application

```bash
# Method 1: Using script
./deploy-gcp.sh --update-only

# Method 2: Manual
docker build -t school-dismissal:latest .
docker tag school-dismissal:latest $IMAGE_URL
docker push $IMAGE_URL
gcloud run deploy school-dismissal --image=$IMAGE_URL --region=$REGION
```

### Scale Application

```bash
# Set minimum instances (prevent cold starts)
gcloud run services update school-dismissal \
  --min-instances=1 \
  --region=$REGION

# Set maximum instances
gcloud run services update school-dismissal \
  --max-instances=20 \
  --region=$REGION

# Increase memory/CPU
gcloud run services update school-dismissal \
  --memory=2Gi \
  --cpu=2 \
  --region=$REGION
```

### Database Management

```bash
# Backup database
gcloud sql backups create --instance=school-dismissal-db

# List backups
gcloud sql backups list --instance=school-dismissal-db

# Restore from backup
gcloud sql backups restore BACKUP_ID --backup-instance=school-dismissal-db

# Connect to database
gcloud sql connect school-dismissal-db --user=postgres

# Scale database
gcloud sql instances patch school-dismissal-db --tier=db-g1-small
```

### Monitor Costs

```bash
# View current month's costs
gcloud billing accounts list
gcloud billing projects describe $PROJECT_ID

# Set up budget alerts (recommended)
# Go to: https://console.cloud.google.com/billing/budgets
```

---

## Environment Variables

### Update Environment Variables

```bash
# Update public env vars
gcloud run services update school-dismissal \
  --update-env-vars="APP_URL=https://yourdomain.com,EMAIL_FROM=School <noreply@yourdomain.com>" \
  --region=$REGION

# Update secrets
echo -n "new_value" | gcloud secrets versions add SECRET_NAME --data-file=-

# The service will automatically use the latest secret version
```

---

## Security Best Practices

### 1. Restrict Database Access

```bash
# Disable public IP for Cloud SQL
gcloud sql instances patch school-dismissal-db --no-assign-ip

# Use Private IP (requires VPC setup)
gcloud sql instances patch school-dismissal-db \
  --network=projects/$PROJECT_ID/global/networks/default \
  --no-assign-ip
```

### 2. Set Up IAM Roles

```bash
# Grant minimal permissions
gcloud projects add-iam-policy-binding $PROJECT_ID \
  --member="serviceAccount:SERVICE_ACCOUNT_EMAIL" \
  --role="roles/cloudsql.client"
```

### 3. Enable Cloud Armor (DDoS Protection)

```bash
# Create security policy
gcloud compute security-policies create school-dismissal-policy \
  --description="Security policy for School Dismissal"

# Add rate limiting rules
gcloud compute security-policies rules create 1000 \
  --security-policy=school-dismissal-policy \
  --action=rate-based-ban \
  --rate-limit-threshold-count=100 \
  --rate-limit-threshold-interval-sec=60 \
  --ban-duration-sec=600
```

### 4. Set Up Secret Rotation

```bash
# Rotate secrets regularly
echo -n "$(openssl rand -base64 64)" | gcloud secrets versions add SESSION_SECRET --data-file=-
```

---

## Monitoring & Alerts

### Set Up Uptime Checks

```bash
# Create uptime check
gcloud monitoring uptime create school-dismissal-uptime \
  --resource-type=uptime-url \
  --host=$SERVICE_URL \
  --path=/api/health \
  --check-interval=60s

# Create alert policy
# Go to: https://console.cloud.google.com/monitoring/alerting
```

### View Metrics

```bash
# Request count
gcloud monitoring time-series list \
  --filter="metric.type=\"run.googleapis.com/request_count\""

# View in Cloud Console
# Go to: https://console.cloud.google.com/run
```

---

## CI/CD Setup (GitHub Actions)

Create `.github/workflows/deploy-gcp.yml`:

```yaml
name: Deploy to Cloud Run

on:
  push:
    branches: [ main ]

env:
  PROJECT_ID: your-project-id
  SERVICE_NAME: school-dismissal
  REGION: us-central1

jobs:
  deploy:
    runs-on: ubuntu-latest

    steps:
    - uses: actions/checkout@v3

    - name: Authenticate to Google Cloud
      uses: google-github-actions/auth@v1
      with:
        credentials_json: ${{ secrets.GCP_SA_KEY }}

    - name: Set up Cloud SDK
      uses: google-github-actions/setup-gcloud@v1

    - name: Configure Docker
      run: gcloud auth configure-docker ${{ env.REGION }}-docker.pkg.dev

    - name: Build and Push
      run: |
        docker build -t ${{ env.REGION }}-docker.pkg.dev/${{ env.PROJECT_ID }}/school-dismissal-repo/school-dismissal:${{ github.sha }} .
        docker push ${{ env.REGION }}-docker.pkg.dev/${{ env.PROJECT_ID }}/school-dismissal-repo/school-dismissal:${{ github.sha }}

    - name: Deploy to Cloud Run
      run: |
        gcloud run deploy ${{ env.SERVICE_NAME }} \
          --image=${{ env.REGION }}-docker.pkg.dev/${{ env.PROJECT_ID }}/school-dismissal-repo/school-dismissal:${{ github.sha }} \
          --region=${{ env.REGION }} \
          --platform=managed
```

---

## Troubleshooting

### Issue: Container fails to start

```bash
# Check logs
gcloud run services logs read school-dismissal --region=$REGION --limit=100

# Common issues:
# - Port mismatch (ensure PORT=5001)
# - Database connection failed (check DATABASE_URL)
# - Missing secrets (check Secret Manager)
```

### Issue: Database connection timeout

```bash
# Verify Cloud SQL instance is running
gcloud sql instances describe school-dismissal-db

# Check Cloud SQL connection is configured
gcloud run services describe school-dismissal --region=$REGION

# Ensure DATABASE_URL includes Unix socket path
# Format: postgresql://user:pass@localhost/db?host=/cloudsql/CONNECTION_NAME
```

### Issue: Cold starts are slow

```bash
# Set minimum instances to 1
gcloud run services update school-dismissal --min-instances=1 --region=$REGION

# Note: This will increase costs (~$10/month) but eliminates cold starts
```

### Issue: Out of memory

```bash
# Increase memory
gcloud run services update school-dismissal --memory=2Gi --region=$REGION
```

---

## Backup & Disaster Recovery

### Automated Backups

Cloud SQL automatically creates backups. To ensure they're enabled:

```bash
# Enable automated backups
gcloud sql instances patch school-dismissal-db \
  --backup-start-time=03:00 \
  --retained-backups-count=7

# Create on-demand backup
gcloud sql backups create --instance=school-dismissal-db --description="Manual backup"
```

### Export Database

```bash
# Export to Cloud Storage
BUCKET_NAME="school-dismissal-backups-$(date +%s)"
gsutil mb gs://$BUCKET_NAME

gcloud sql export sql school-dismissal-db gs://$BUCKET_NAME/backup-$(date +%Y%m%d).sql \
  --database=school_dismissal
```

### Restore Database

```bash
# Import from Cloud Storage
gcloud sql import sql school-dismissal-db gs://$BUCKET_NAME/backup.sql \
  --database=school_dismissal
```

---

## Comparison: GCP vs AWS vs Azure

| Feature | GCP Cloud Run | AWS Lightsail | Azure Container Instances |
|---------|---------------|---------------|---------------------------|
| **Cost** | $7-15/mo | $25/mo | $20-30/mo |
| **Free Tier** | 2M requests/mo | None | 1M requests/mo |
| **Cold Starts** | Yes (0-2s) | No | Yes |
| **Scaling** | Automatic | Manual | Manual |
| **Min Cost** | $0 if unused | $25 always | $10 always |
| **Setup Time** | 10 min | 15 min | 15 min |
| **Best For** | Variable traffic | Consistent traffic | Windows containers |

---

## Migration from AWS/Other Platforms

### From AWS Lightsail/EKS

1. Export database from AWS RDS/Lightsail
2. Import to Cloud SQL
3. Update environment variables
4. Deploy to Cloud Run

```bash
# Export from AWS
pg_dump -h AWS_HOST -U username -d database > backup.sql

# Import to GCP
gcloud sql import sql school-dismissal-db gs://bucket/backup.sql --database=school_dismissal
```

### From Docker Compose

Your existing `docker-compose.yml` works great for local development. For production:
- App container → Cloud Run
- Database container → Cloud SQL

---

## Cleanup (Delete Everything)

```bash
# Delete Cloud Run service
gcloud run services delete school-dismissal --region=$REGION --quiet

# Delete Cloud SQL instance
gcloud sql instances delete school-dismissal-db --quiet

# Delete Artifact Registry repository
gcloud artifacts repositories delete school-dismissal-repo --location=$REGION --quiet

# Delete secrets
gcloud secrets delete DATABASE_URL --quiet
gcloud secrets delete SESSION_SECRET --quiet
gcloud secrets delete ADMIN_EMAILS --quiet

# Delete project (removes everything)
gcloud projects delete $PROJECT_ID --quiet
```

---

## Next Steps

1. ✅ Deploy using `./deploy-gcp.sh`
2. ✅ Test your application
3. ✅ Set up custom domain
4. ✅ Configure monitoring alerts
5. ✅ Set up CI/CD pipeline
6. ✅ Enable Cloud Armor for DDoS protection

## Support

- **GCP Documentation**: https://cloud.google.com/run/docs
- **Cloud SQL Docs**: https://cloud.google.com/sql/docs
- **Pricing Calculator**: https://cloud.google.com/products/calculator
- **Community Support**: https://stackoverflow.com/questions/tagged/google-cloud-run

---

## Summary

**GCP Cloud Run is the cheapest and easiest option:**

✅ **$7-15/month** for most schools
✅ **10-minute setup**
✅ **Automatic scaling**
✅ **No server management**
✅ **Free SSL certificates**
✅ **Pay only for what you use**

Perfect for school dismissal apps with variable traffic patterns!
