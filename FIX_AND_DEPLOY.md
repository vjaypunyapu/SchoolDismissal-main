# Fix Permissions and Complete Deployment

## Current Status

✅ **Database**: Created and running
✅ **Artifact Registry**: Created
✅ **Image Built**: Successfully compiled
❌ **Push Failed**: Permission denied

## The Issue

Cloud Build service account needs permission to push to Artifact Registry.

---

## Solution: Fix Permissions via GCP Console (EASIEST)

### Step 1: Open IAM in Browser

Go to: https://console.cloud.google.com/iam-admin/iam?project=school-dismissal-1762519982

### Step 2: Find Cloud Build Service Account

Look for this email in the list:
```
455179602631@cloudbuild.gserviceaccount.com
```

### Step 3: Grant Permission

1. Click the **pencil icon** (Edit) next to that service account
2. Click **"+ ADD ANOTHER ROLE"**
3. In the dropdown, search for and select: **"Artifact Registry Administrator"**
4. Click **"SAVE"**

### Step 4: Retry the Build

**Option A: Via Console (Recommended)**
1. Go to: https://console.cloud.google.com/cloud-build/builds?project=school-dismissal-1762519982
2. Find the latest build (should show as FAILED)
3. Click **"REBUILD"** button

**Option B: Via Terminal**
```bash
cd /Users/arjunpunyapu/Documents/AI/SchoolDismissal-main

/usr/local/share/google-cloud-sdk/bin/gcloud builds submit \
  --tag=us-central1-docker.pkg.dev/school-dismissal-1762519982/school-dismissal-repo/school-dismissal:latest \
  .
```

---

## Alternative: Fix via Terminal

If you prefer using the terminal:

### Step 1: Re-authenticate (if needed)

```bash
/usr/local/share/google-cloud-sdk/bin/gcloud auth login
```

### Step 2: Set Project

```bash
/usr/local/share/google-cloud-sdk/bin/gcloud config set project school-dismissal-1762519982
```

### Step 3: Grant Permission

```bash
/usr/local/share/google-cloud-sdk/bin/gcloud projects add-iam-policy-binding school-dismissal-1762519982 \
  --member=serviceAccount:455179602631@cloudbuild.gserviceaccount.com \
  --role=roles/artifactregistry.admin
```

### Step 4: Rebuild

```bash
cd /Users/arjunpunyapu/Documents/AI/SchoolDismissal-main

/usr/local/share/google-cloud-sdk/bin/gcloud builds submit \
  --tag=us-central1-docker.pkg.dev/school-dismissal-1762519982/school-dismissal-repo/school-dismissal:latest \
  .
```

---

## Once Build Succeeds

After the build completes successfully (shows green "SUCCESS"), run the completion script:

```bash
cd /Users/arjunpunyapu/Documents/AI/SchoolDismissal-main
./complete-deployment.sh
```

This will:
1. Create secrets (DATABASE_URL, SESSION_SECRET, ADMIN_EMAILS)
2. Deploy to Cloud Run
3. Give you the live URL

---

## Full Manual Deployment (If Scripts Fail)

If you prefer to do everything manually:

### 1. Get Database Connection

```bash
DB_CONNECTION_NAME=$(/usr/local/share/google-cloud-sdk/bin/gcloud sql instances describe school-dismissal-db --format="value(connectionName)")
echo $DB_CONNECTION_NAME
```

### 2. Create DATABASE_URL

```bash
DATABASE_URL="postgresql://postgres:test123456@localhost/school_dismissal?host=/cloudsql/$DB_CONNECTION_NAME"
echo $DATABASE_URL
```

### 3. Create Session Secret

```bash
SESSION_SECRET=$(openssl rand -base64 64)
echo $SESSION_SECRET
```

### 4. Create Secrets

```bash
# DATABASE_URL
echo -n "$DATABASE_URL" | /usr/local/share/google-cloud-sdk/bin/gcloud secrets create DATABASE_URL \
  --data-file=- \
  --replication-policy=automatic

# SESSION_SECRET
echo -n "$SESSION_SECRET" | /usr/local/share/google-cloud-sdk/bin/gcloud secrets create SESSION_SECRET \
  --data-file=- \
  --replication-policy=automatic

# ADMIN_EMAILS (replace with your email)
echo -n "your-email@example.com" | /usr/local/share/google-cloud-sdk/bin/gcloud secrets create ADMIN_EMAILS \
  --data-file=- \
  --replication-policy=automatic
```

### 5. Deploy to Cloud Run

```bash
/usr/local/share/google-cloud-sdk/bin/gcloud run deploy school-dismissal \
  --image=us-central1-docker.pkg.dev/school-dismissal-1762519982/school-dismissal-repo/school-dismissal:latest \
  --platform=managed \
  --region=us-central1 \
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

### 6. Get Your URL

```bash
/usr/local/share/google-cloud-sdk/bin/gcloud run services describe school-dismissal \
  --region=us-central1 \
  --format="value(status.url)"
```

### 7. Run Database Migrations

**Option A: Using Cloud Shell**
1. Go to: https://console.cloud.google.com
2. Click "Activate Cloud Shell" (icon in top right)
3. Run:
```bash
git clone YOUR_GITHUB_REPO_URL
cd SchoolDismissal-main
npm install
export DATABASE_URL="postgresql://postgres:test123456@localhost/school_dismissal?host=/cloudsql/$DB_CONNECTION_NAME"
npm run db:push
```

**Option B: Locally with Cloud SQL Proxy**
```bash
# Download proxy
curl -o cloud-sql-proxy https://storage.googleapis.com/cloud-sql-connectors/cloud-sql-proxy/v2.8.0/cloud-sql-proxy.darwin.amd64
chmod +x cloud-sql-proxy

# Start proxy in background
./cloud-sql-proxy $DB_CONNECTION_NAME --port=5432 &

# Run migrations
export DATABASE_URL="postgresql://postgres:test123456@localhost:5432/school_dismissal"
npm run db:push

# Stop proxy
pkill cloud-sql-proxy
rm cloud-sql-proxy
```

---

## Troubleshooting

### "Permission denied" errors

Make sure you granted the **Artifact Registry Administrator** role to:
```
455179602631@cloudbuild.gserviceaccount.com
```

### "Authentication required"

Run:
```bash
/usr/local/share/google-cloud-sdk/bin/gcloud auth login
```

### Check build status

```bash
/usr/local/share/google-cloud-sdk/bin/gcloud builds list --limit=5
```

Or visit: https://console.cloud.google.com/cloud-build/builds?project=school-dismissal-1762519982

### View Cloud Run logs

```bash
/usr/local/share/google-cloud-sdk/bin/gcloud run services logs read school-dismissal --region=us-central1
```

---

## Summary

**What's Done:**
- ✅ Database created
- ✅ Artifact Registry created
- ✅ Image built successfully

**What's Left:**
- Fix permissions (2 minutes)
- Retry build (5 minutes)
- Deploy to Cloud Run (2 minutes)
- Run migrations (2 minutes)

**Total time to complete:** ~10 minutes

**Your Project:**
- ID: `school-dismissal-1762519982`
- Region: `us-central1`
- Database: `school-dismissal-db`
- Password: `test123456`

---

## Quick Start (Recommended Path)

1. **Fix permission in browser**: https://console.cloud.google.com/iam-admin/iam?project=school-dismissal-1762519982
   - Grant "Artifact Registry Administrator" to Cloud Build service account

2. **Rebuild in browser**: https://console.cloud.google.com/cloud-build/builds?project=school-dismissal-1762519982
   - Click "REBUILD" on latest build

3. **Wait for success** (5 minutes)

4. **Run completion script**:
   ```bash
   ./complete-deployment.sh
   ```

5. **Done!** Your app will be live 🎉
