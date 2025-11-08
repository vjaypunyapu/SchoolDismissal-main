# AWS Lightsail Deployment Guide - School Dismissal Management System

Deploy your School Dismissal app to AWS Lightsail for **$15-25/month** (vs $178/month for EKS).

## Cost Comparison

| Service | Monthly Cost |
|---------|--------------|
| **AWS Lightsail** (this guide) | **$15-25** |
| AWS EKS | $178 |
| AWS ECS Fargate | $50-80 |
| AWS Elastic Beanstalk | $50-70 |

## What You'll Get

- Container-based deployment with Docker Compose
- Managed PostgreSQL database
- SSL certificate (free with Let's Encrypt)
- Static IP address
- Load balancing (if needed)
- Automated backups
- Simple web-based management

---

## Prerequisites

1. **AWS Account**
2. **AWS CLI** installed
3. **Domain name** (optional but recommended)
4. **API Keys**:
   - Resend API key (https://resend.com/api-keys)
   - Firebase credentials (https://console.firebase.google.com/)

Install AWS CLI:
```bash
# macOS
brew install awscli

# Configure
aws configure
```

---

## Option A: Web Console Deployment (Easiest)

### Step 1: Create Lightsail Container Service

1. Go to https://lightsail.aws.amazon.com/
2. Click **"Create container service"**
3. Choose:
   - **Service location**: US East (Ohio) or closest to you
   - **Container service capacity**:
     - **Micro** ($7/month, 0.25 vCPU, 512 MB RAM) - For testing
     - **Small** ($10/month, 0.5 vCPU, 1 GB RAM) - For light production
     - **Medium** ($20/month, 1 vCPU, 2 GB RAM) - Recommended for production
   - **Service name**: school-dismissal
4. Click **"Create container service"**

### Step 2: Create Lightsail Database

1. Go to https://lightsail.aws.amazon.com/
2. Click **"Create database"**
3. Choose:
   - **Database engine**: PostgreSQL 16
   - **Database plan**:
     - **$15/month** (1 GB RAM, 40 GB SSD) - Recommended
     - **$30/month** (2 GB RAM, 80 GB SSD) - For larger schools
   - **Database name**: school-dismissal-db
   - **Master username**: school_admin
   - **Master password**: Generate a secure password (save it!)
4. Click **"Create database"**
5. Wait 5-10 minutes for database to be ready

### Step 3: Configure Database Connectivity

1. Go to your database in Lightsail console
2. Click **"Networking"** tab
3. Enable **"Public mode"** (we'll secure it in Step 7)
4. Note the **endpoint** (e.g., `ls-xxx.us-east-1.rds.amazonaws.com`)
5. Click **"Management"** tab
6. Note your connection details

### Step 4: Build and Push Docker Image

Open terminal and navigate to your project:

```bash
cd /Users/arjunpunyapu/Documents/AI/SchoolDismissal-main

# Build the Docker image
docker build -t school-dismissal:latest .

# Test locally (optional)
docker run -p 5001:5001 school-dismissal:latest
```

### Step 5: Push to Lightsail

```bash
# Get push commands from Lightsail console
# Go to your container service → "Deployments" tab → "Push your image"
# Or use this command:

aws lightsail push-container-image \
  --service-name school-dismissal \
  --label school-dismissal \
  --image school-dismissal:latest

# Note the output image name, looks like:
# :school-dismissal.school-dismissal.1
```

### Step 6: Create Deployment Configuration

Create a file `lightsail-deployment.json`:

```json
{
  "serviceName": "school-dismissal",
  "containers": {
    "app": {
      "image": ":school-dismissal.school-dismissal.1",
      "ports": {
        "5001": "HTTP"
      },
      "environment": {
        "NODE_ENV": "production",
        "PORT": "5001",
        "DATABASE_URL": "postgres://school_admin:YOUR_PASSWORD@YOUR_DB_ENDPOINT:5432/postgres",
        "SESSION_SECRET": "GENERATE_WITH_openssl_rand_base64_64",
        "ADMIN_EMAILS": "admin@yourschool.edu",
        "RESEND_API_KEY": "re_YOUR_KEY",
        "VITE_FIREBASE_API_KEY": "YOUR_FIREBASE_KEY",
        "VITE_FIREBASE_PROJECT_ID": "YOUR_PROJECT_ID",
        "VITE_FIREBASE_APP_ID": "YOUR_APP_ID",
        "EMAIL_FROM": "School Dismissal <noreply@yourdomain.com>",
        "APP_URL": "https://yourdomain.com"
      }
    }
  },
  "publicEndpoint": {
    "containerName": "app",
    "containerPort": 5001,
    "healthCheck": {
      "healthyThreshold": 2,
      "unhealthyThreshold": 2,
      "timeoutSeconds": 5,
      "intervalSeconds": 30,
      "path": "/api/health",
      "successCodes": "200"
    }
  }
}
```

**IMPORTANT**: Replace the following in the file:
- `YOUR_PASSWORD` - Database password from Step 2
- `YOUR_DB_ENDPOINT` - Database endpoint from Step 3
- `SESSION_SECRET` - Generate with: `openssl rand -base64 64`
- `ADMIN_EMAILS` - Your admin email
- `RESEND_API_KEY` - Your Resend API key
- Firebase credentials - From Firebase console
- `yourdomain.com` - Your actual domain

### Step 7: Deploy

```bash
# Deploy to Lightsail
aws lightsail create-container-service-deployment \
  --cli-input-json file://lightsail-deployment.json

# Check deployment status
aws lightsail get-container-services --service-name school-dismissal
```

Wait 2-3 minutes for deployment to complete.

### Step 8: Run Database Migrations

```bash
# Get the public URL
LIGHTSAIL_URL=$(aws lightsail get-container-services \
  --service-name school-dismissal \
  --query 'containerServices[0].url' \
  --output text)

echo "Your app URL: https://$LIGHTSAIL_URL"

# Access the container to run migrations
# This requires enabling container access in Lightsail console
# Or you can use a one-time migration container
```

**Alternative**: Use a temporary EC2 instance or Cloud9 to run migrations:

```bash
# Install PostgreSQL client
sudo apt-get update
sudo apt-get install postgresql-client

# Clone your repo
git clone YOUR_REPO_URL
cd SchoolDismissal-main
npm install
npm run db:push
```

### Step 9: Setup Custom Domain & SSL

1. Go to your Lightsail container service
2. Click **"Custom domains"** tab
3. Click **"Create certificate"**
4. Enter your domain (e.g., `school.example.com`)
5. Click **"Create"**
6. Add the CNAME records shown to your DNS provider
7. Wait for certificate validation (5-30 minutes)
8. Once validated, attach the certificate to your service

---

## Option B: CLI Deployment (Faster)

Here's a complete automated script:

### Quick Deploy Script

Create `deploy-lightsail.sh`:

```bash
#!/bin/bash

set -e

# Configuration
SERVICE_NAME="school-dismissal"
DB_NAME="school-dismissal-db"
REGION="us-east-1"
CONTAINER_POWER="small"  # micro, small, medium, large
DB_PLAN="medium_1_0"     # medium_1_0 = $15/month

echo "========================================"
echo "AWS Lightsail Deployment"
echo "========================================"

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

print_success() { echo -e "${GREEN}✓ $1${NC}"; }
print_info() { echo -e "${YELLOW}ℹ $1${NC}"; }

# Check AWS CLI
command -v aws >/dev/null 2>&1 || { echo "AWS CLI required"; exit 1; }

# Create database
print_info "Creating Lightsail database..."
DB_PASSWORD=$(openssl rand -base64 32)

aws lightsail create-relational-database \
  --relational-database-name $DB_NAME \
  --relational-database-blueprint-id postgres_16 \
  --relational-database-bundle-id $DB_PLAN \
  --master-database-name postgres \
  --master-username school_admin \
  --master-user-password "$DB_PASSWORD" \
  --publicly-accessible \
  --no-backup-retention \
  --region $REGION 2>/dev/null || print_info "Database may already exist"

print_success "Database Password: $DB_PASSWORD"
print_info "Waiting for database to be ready (5-10 minutes)..."

# Wait for database
while true; do
  STATUS=$(aws lightsail get-relational-database \
    --relational-database-name $DB_NAME \
    --query 'relationalDatabase.state' \
    --output text 2>/dev/null || echo "pending")

  if [ "$STATUS" = "available" ]; then
    break
  fi
  echo "Database status: $STATUS"
  sleep 30
done

# Get database endpoint
DB_ENDPOINT=$(aws lightsail get-relational-database \
  --relational-database-name $DB_NAME \
  --query 'relationalDatabase.masterEndpoint.address' \
  --output text)

print_success "Database ready at: $DB_ENDPOINT"

# Create container service
print_info "Creating container service..."
aws lightsail create-container-service \
  --service-name $SERVICE_NAME \
  --power $CONTAINER_POWER \
  --scale 1 \
  --region $REGION 2>/dev/null || print_info "Service may already exist"

print_info "Waiting for container service (2-3 minutes)..."
sleep 120

# Build and push image
print_info "Building Docker image..."
docker build -t school-dismissal:latest .

print_info "Pushing to Lightsail..."
aws lightsail push-container-image \
  --service-name $SERVICE_NAME \
  --label school-dismissal \
  --image school-dismissal:latest \
  --region $REGION

# Generate session secret
SESSION_SECRET=$(openssl rand -base64 64)

print_info "Configuration values (SAVE THESE):"
echo "DATABASE_URL=postgres://school_admin:$DB_PASSWORD@$DB_ENDPOINT:5432/postgres"
echo "SESSION_SECRET=$SESSION_SECRET"
echo ""
print_info "Next steps:"
echo "1. Edit lightsail-deployment.json with the values above"
echo "2. Add your Resend API key and Firebase credentials"
echo "3. Run: aws lightsail create-container-service-deployment --cli-input-json file://lightsail-deployment.json"

# Save config
cat > lightsail-config.env <<EOF
DB_PASSWORD=$DB_PASSWORD
DB_ENDPOINT=$DB_ENDPOINT
SESSION_SECRET=$SESSION_SECRET
DATABASE_URL=postgres://school_admin:$DB_PASSWORD@$DB_ENDPOINT:5432/postgres
EOF

print_success "Configuration saved to lightsail-config.env"
```

Make it executable and run:

```bash
chmod +x deploy-lightsail.sh
./deploy-lightsail.sh
```

---

## Managing Your Deployment

### View Logs

```bash
# Via CLI
aws lightsail get-container-log \
  --service-name school-dismissal \
  --container-name app

# Or in web console: Container service → Metrics → View logs
```

### Update Application

```bash
# Build new image
docker build -t school-dismissal:latest .

# Push to Lightsail
aws lightsail push-container-image \
  --service-name school-dismissal \
  --label school-dismissal \
  --image school-dismissal:latest

# Update the deployment JSON with new image version
# Then redeploy
aws lightsail create-container-service-deployment \
  --cli-input-json file://lightsail-deployment.json
```

### Scale Up/Down

```bash
# Scale to 2 containers
aws lightsail update-container-service \
  --service-name school-dismissal \
  --scale 2

# Upgrade to medium power
aws lightsail update-container-service \
  --service-name school-dismissal \
  --power medium
```

### Backup Database

```bash
# Create snapshot
aws lightsail create-relational-database-snapshot \
  --relational-database-name school-dismissal-db \
  --relational-database-snapshot-name school-dismissal-backup-$(date +%Y%m%d)

# List snapshots
aws lightsail get-relational-database-snapshots
```

### Monitor Resources

1. Go to Lightsail console
2. Select your container service
3. Click **"Metrics"** tab
4. View CPU, Memory, Network usage

---

## Cost Breakdown (Monthly)

### Minimal Setup ($17/month)
- Container Service: Micro ($7)
- Database: Standard ($15)
- **Total: $22/month**

### Recommended Setup ($25/month)
- Container Service: Small ($10)
- Database: Standard ($15)
- **Total: $25/month**

### Production Setup ($35/month)
- Container Service: Medium ($20)
- Database: Standard ($15)
- **Total: $35/month**

### High Availability ($65/month)
- Container Service: Medium x2 ($40)
- Database: High availability ($30)
- **Total: $70/month**

**Note**: Includes 500 GB data transfer. Additional transfer: $0.09/GB

---

## Troubleshooting

### Container Not Starting

```bash
# Check logs
aws lightsail get-container-log \
  --service-name school-dismissal \
  --container-name app \
  --page-token latest

# Common issues:
# - Wrong environment variables
# - Database connection failed
# - Port mismatch (must be 5001)
```

### Database Connection Issues

```bash
# Test from local machine
psql "postgres://school_admin:PASSWORD@ENDPOINT:5432/postgres"

# Check public access is enabled in Lightsail console
# Verify DATABASE_URL format is correct
```

### Cannot Access Application

```bash
# Get service URL
aws lightsail get-container-services \
  --service-name school-dismissal \
  --query 'containerServices[0].url'

# Check deployment status
aws lightsail get-container-services \
  --service-name school-dismissal \
  --query 'containerServices[0].state'

# Should be "RUNNING"
```

---

## Security Recommendations

### 1. Restrict Database Access

After deployment, restrict database to only accept connections from your container:

```bash
# Disable public access (after initial setup)
aws lightsail update-relational-database \
  --relational-database-name school-dismissal-db \
  --no-publicly-accessible
```

### 2. Use Secrets Manager (Optional)

For additional security, use AWS Secrets Manager:

```bash
# Store secrets
aws secretsmanager create-secret \
  --name school-dismissal/secrets \
  --secret-string '{"SESSION_SECRET":"xxx","RESEND_API_KEY":"xxx"}'

# Update your app to fetch from Secrets Manager
```

### 3. Enable Container Access Control

In Lightsail console:
1. Container service → Settings
2. Enable container access control
3. Restrict access to specific IP addresses

### 4. Regular Updates

```bash
# Update base image regularly
docker build --pull -t school-dismissal:latest .
```

---

## Backup Strategy

### Automated Database Backups

Enable automatic backups:

```bash
aws lightsail update-relational-database \
  --relational-database-name school-dismissal-db \
  --enable-backup-retention
```

### Manual Backups

```bash
# Database snapshot
aws lightsail create-relational-database-snapshot \
  --relational-database-name school-dismissal-db \
  --relational-database-snapshot-name backup-$(date +%Y%m%d)

# Container service snapshot (not needed, images are in registry)
```

---

## Monitoring & Alerts

### Setup CloudWatch Alarms (Optional)

```bash
# High CPU alert
aws cloudwatch put-metric-alarm \
  --alarm-name school-dismissal-high-cpu \
  --alarm-description "Alert when CPU > 80%" \
  --metric-name CPUUtilization \
  --namespace AWS/Lightsail \
  --statistic Average \
  --period 300 \
  --threshold 80 \
  --comparison-operator GreaterThanThreshold
```

---

## Migration from Lightsail to EKS (Future)

If you outgrow Lightsail, you can easily migrate:

1. Your Docker images work on both platforms
2. Your Kubernetes manifests in `/k8s` are ready to use
3. Export database and import to RDS
4. Update DNS to point to new EKS load balancer

---

## Cleanup (Delete Everything)

```bash
# Delete container service
aws lightsail delete-container-service \
  --service-name school-dismissal

# Delete database (CAUTION: Data will be lost!)
aws lightsail delete-relational-database \
  --relational-database-name school-dismissal-db \
  --skip-final-snapshot

# Or create final snapshot before deleting
aws lightsail delete-relational-database \
  --relational-database-name school-dismissal-db \
  --final-relational-database-snapshot-name final-backup
```

---

## Comparison: Lightsail vs EKS

| Feature | Lightsail | EKS |
|---------|-----------|-----|
| **Cost** | $17-35/mo | $178/mo |
| **Complexity** | Simple | Complex |
| **Setup Time** | 15 min | 2 hours |
| **Scaling** | Manual | Auto |
| **Management** | GUI + CLI | kubectl |
| **Best For** | Small-medium apps | Enterprise |
| **Max Scale** | ~5000 users | Unlimited |

---

## Next Steps

1. Run `./deploy-lightsail.sh`
2. Configure `lightsail-deployment.json` with your secrets
3. Deploy your app
4. Set up custom domain
5. Run database migrations
6. Test your application

## Support

- **Lightsail Docs**: https://docs.aws.amazon.com/lightsail/
- **Pricing**: https://aws.amazon.com/lightsail/pricing/
- **Forums**: https://forums.aws.amazon.com/forum.jspa?forumID=231

**Your app will be live at**: https://SERVICE_NAME.REGION.cs.amazonlightsail.com
