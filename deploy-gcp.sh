#!/bin/bash

# School Dismissal - GCP Cloud Run Deployment Script
# Cost: $7-15/month (cheapest option!)

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

print_success() { echo -e "${GREEN}✓ $1${NC}"; }
print_error() { echo -e "${RED}✗ $1${NC}"; }
print_warning() { echo -e "${YELLOW}⚠ $1${NC}"; }
print_info() { echo -e "${BLUE}ℹ $1${NC}"; }

echo "=========================================="
echo "GCP Cloud Run Deployment"
echo "Cost: ~\$7-15/month (serverless!)"
echo "=========================================="
echo ""

# Check prerequisites
check_prerequisites() {
    echo "Checking prerequisites..."

    command -v gcloud >/dev/null 2>&1 || {
        print_error "gcloud CLI is required but not installed."
        echo "Install: brew install --cask google-cloud-sdk"
        echo "Or visit: https://cloud.google.com/sdk/docs/install"
        exit 1
    }

    command -v docker >/dev/null 2>&1 || {
        print_error "Docker is required but not installed."
        exit 1
    }

    docker ps >/dev/null 2>&1 || {
        print_error "Docker is not running. Please start Docker Desktop."
        exit 1
    }

    # Check if logged in to gcloud
    gcloud auth list --filter=status:ACTIVE --format="value(account)" >/dev/null 2>&1 || {
        print_error "Not logged in to gcloud."
        echo "Run: gcloud auth login"
        exit 1
    }

    print_success "All prerequisites installed"
}

# Get or create project
setup_project() {
    echo ""
    echo "=========================================="
    echo "Project Setup"
    echo "=========================================="

    # Check if user wants to use existing project
    read -p "Use existing GCP project? (yes/no): " USE_EXISTING

    if [ "$USE_EXISTING" = "yes" ]; then
        # List projects
        gcloud projects list --format="table(projectId,name)"
        read -p "Enter project ID: " PROJECT_ID

        # Verify project exists
        gcloud projects describe $PROJECT_ID >/dev/null 2>&1 || {
            print_error "Project not found"
            exit 1
        }
    else
        # Create new project
        PROJECT_ID="school-dismissal-$(date +%s)"
        PROJECT_NAME="School Dismissal"

        print_info "Creating project: $PROJECT_ID"
        gcloud projects create $PROJECT_ID --name="$PROJECT_NAME" || {
            print_error "Failed to create project. You may need to enable billing."
            exit 1
        }

        print_warning "Please enable billing for this project:"
        echo "https://console.cloud.google.com/billing/linkedaccount?project=$PROJECT_ID"
        read -p "Press Enter after enabling billing..."
    fi

    # Set active project
    gcloud config set project $PROJECT_ID
    print_success "Using project: $PROJECT_ID"
}

# Get user configuration
get_user_inputs() {
    echo ""
    echo "=========================================="
    echo "Configuration"
    echo "=========================================="

    # Region
    echo "Select region (choose closest to your users):"
    echo "  1) us-central1 (Iowa)"
    echo "  2) us-east1 (South Carolina)"
    echo "  3) us-west1 (Oregon)"
    echo "  4) europe-west1 (Belgium)"
    echo "  5) asia-southeast1 (Singapore)"
    read -p "Enter choice [1-5] (default: 1): " REGION_CHOICE

    case $REGION_CHOICE in
        2) REGION="us-east1" ;;
        3) REGION="us-west1" ;;
        4) REGION="europe-west1" ;;
        5) REGION="asia-southeast1" ;;
        *) REGION="us-central1" ;;
    esac

    # Admin email
    read -p "Enter admin email address: " ADMIN_EMAIL
    while [ -z "$ADMIN_EMAIL" ]; do
        print_warning "Admin email is required"
        read -p "Enter admin email address: " ADMIN_EMAIL
    done

    # Domain
    read -p "Enter your domain (or press Enter for Cloud Run default): " DOMAIN

    # Resend API key
    read -p "Enter Resend API key (or press Enter to skip): " RESEND_API_KEY
    if [ -z "$RESEND_API_KEY" ]; then
        RESEND_API_KEY="re_placeholder"
        print_warning "Email notifications will not work without Resend API key"
    fi

    # Firebase
    read -p "Enter Firebase API key (or press Enter to skip): " FIREBASE_API_KEY
    read -p "Enter Firebase Project ID (or press Enter to skip): " FIREBASE_PROJECT_ID
    read -p "Enter Firebase App ID (or press Enter to skip): " FIREBASE_APP_ID

    # Database tier
    echo ""
    echo "Select database tier:"
    echo "  1) db-f1-micro (~\$7/month) - 0.6 GB RAM, 3 GB storage"
    echo "  2) db-g1-small (~\$25/month) - 1.7 GB RAM, 10 GB storage"
    read -p "Enter choice [1-2] (default: 1): " DB_TIER_CHOICE

    case $DB_TIER_CHOICE in
        2) DB_TIER="db-g1-small" ;;
        *) DB_TIER="db-f1-micro" ;;
    esac

    # Service name
    SERVICE_NAME="school-dismissal"

    echo ""
    print_info "Configuration Summary:"
    echo "  Project: $PROJECT_ID"
    echo "  Region: $REGION"
    echo "  Database: $DB_TIER"
    echo "  Admin: $ADMIN_EMAIL"
    echo ""
    read -p "Continue? (yes/no): " CONFIRM
    if [ "$CONFIRM" != "yes" ]; then
        print_error "Deployment cancelled"
        exit 0
    fi
}

# Enable required APIs
enable_apis() {
    echo ""
    echo "=========================================="
    echo "Enabling Required APIs"
    echo "=========================================="

    print_info "This may take 1-2 minutes..."

    gcloud services enable \
        run.googleapis.com \
        sql-component.googleapis.com \
        sqladmin.googleapis.com \
        artifactregistry.googleapis.com \
        secretmanager.googleapis.com \
        cloudresourcemanager.googleapis.com \
        compute.googleapis.com 2>/dev/null || print_warning "Some APIs may already be enabled"

    print_success "APIs enabled"
}

# Create Cloud SQL database
create_database() {
    echo ""
    echo "=========================================="
    echo "Creating Cloud SQL Database"
    echo "=========================================="

    # Generate secure password
    DB_PASSWORD=$(openssl rand -base64 32 | tr -d "=+/" | cut -c1-25)

    print_info "Creating Cloud SQL instance (5-10 minutes)..."

    gcloud sql instances create school-dismissal-db \
        --database-version=POSTGRES_16 \
        --tier=$DB_TIER \
        --region=$REGION \
        --storage-type=SSD \
        --storage-size=10GB \
        --storage-auto-increase \
        --backup-start-time=03:00 \
        --enable-bin-log \
        --retained-backups-count=7 \
        --root-password="$DB_PASSWORD" \
        --database-flags=cloudsql.iam_authentication=on 2>/dev/null || {
        print_warning "Database may already exist"

        # Get existing instance
        DB_EXISTS=$(gcloud sql instances describe school-dismissal-db --format="value(name)" 2>/dev/null || echo "")

        if [ -z "$DB_EXISTS" ]; then
            print_error "Failed to create database"
            exit 1
        fi

        print_info "Using existing database"
        read -p "Enter database password: " DB_PASSWORD
    }

    # Wait for instance to be ready
    print_info "Waiting for database to be ready..."
    while true; do
        STATUS=$(gcloud sql instances describe school-dismissal-db --format="value(state)" 2>/dev/null || echo "PENDING_CREATE")

        if [ "$STATUS" = "RUNNABLE" ]; then
            break
        fi

        echo "  Status: $STATUS (waiting...)"
        sleep 20
    done

    # Create database
    print_info "Creating database..."
    gcloud sql databases create school_dismissal \
        --instance=school-dismissal-db 2>/dev/null || print_warning "Database may already exist"

    # Get connection name
    DB_CONNECTION_NAME=$(gcloud sql instances describe school-dismissal-db --format="value(connectionName)")

    # Construct DATABASE_URL for Cloud Run (using Unix socket)
    DATABASE_URL="postgresql://postgres:$DB_PASSWORD@localhost/school_dismissal?host=/cloudsql/$DB_CONNECTION_NAME"

    print_success "Database created: $DB_CONNECTION_NAME"
}

# Set up Artifact Registry
setup_artifact_registry() {
    echo ""
    echo "=========================================="
    echo "Setting Up Artifact Registry"
    echo "=========================================="

    print_info "Creating repository..."

    gcloud artifacts repositories create school-dismissal-repo \
        --repository-format=docker \
        --location=$REGION \
        --description="School Dismissal container images" 2>/dev/null || print_warning "Repository may already exist"

    # Configure Docker auth
    gcloud auth configure-docker $REGION-docker.pkg.dev --quiet

    print_success "Artifact Registry ready"
}

# Build and push Docker image
build_and_push_image() {
    echo ""
    echo "=========================================="
    echo "Building and Pushing Docker Image"
    echo "=========================================="

    print_info "Building Docker image..."
    docker build -t school-dismissal:latest .

    # Tag for GCP
    IMAGE_URL="$REGION-docker.pkg.dev/$PROJECT_ID/school-dismissal-repo/school-dismissal:latest"
    docker tag school-dismissal:latest $IMAGE_URL

    print_info "Pushing to Artifact Registry..."
    docker push $IMAGE_URL

    print_success "Image pushed: $IMAGE_URL"
}

# Create secrets
create_secrets() {
    echo ""
    echo "=========================================="
    echo "Creating Secrets"
    echo "=========================================="

    # Generate session secret
    SESSION_SECRET=$(openssl rand -base64 64)

    # Create secrets
    print_info "Creating secrets in Secret Manager..."

    echo -n "$DATABASE_URL" | gcloud secrets create DATABASE_URL --data-file=- --replication-policy=automatic 2>/dev/null || {
        print_warning "DATABASE_URL secret exists, updating..."
        echo -n "$DATABASE_URL" | gcloud secrets versions add DATABASE_URL --data-file=-
    }

    echo -n "$SESSION_SECRET" | gcloud secrets create SESSION_SECRET --data-file=- --replication-policy=automatic 2>/dev/null || {
        print_warning "SESSION_SECRET secret exists, updating..."
        echo -n "$SESSION_SECRET" | gcloud secrets versions add SESSION_SECRET --data-file=-
    }

    echo -n "$ADMIN_EMAIL" | gcloud secrets create ADMIN_EMAILS --data-file=- --replication-policy=automatic 2>/dev/null || {
        print_warning "ADMIN_EMAILS secret exists, updating..."
        echo -n "$ADMIN_EMAIL" | gcloud secrets versions add ADMIN_EMAILS --data-file=-
    }

    if [ "$RESEND_API_KEY" != "re_placeholder" ]; then
        echo -n "$RESEND_API_KEY" | gcloud secrets create RESEND_API_KEY --data-file=- --replication-policy=automatic 2>/dev/null || {
            echo -n "$RESEND_API_KEY" | gcloud secrets versions add RESEND_API_KEY --data-file=-
        }
    fi

    if [ -n "$FIREBASE_API_KEY" ]; then
        echo -n "$FIREBASE_API_KEY" | gcloud secrets create VITE_FIREBASE_API_KEY --data-file=- --replication-policy=automatic 2>/dev/null || {
            echo -n "$FIREBASE_API_KEY" | gcloud secrets versions add VITE_FIREBASE_API_KEY --data-file=-
        }
        echo -n "$FIREBASE_PROJECT_ID" | gcloud secrets create VITE_FIREBASE_PROJECT_ID --data-file=- --replication-policy=automatic 2>/dev/null || {
            echo -n "$FIREBASE_PROJECT_ID" | gcloud secrets versions add VITE_FIREBASE_PROJECT_ID --data-file=-
        }
        echo -n "$FIREBASE_APP_ID" | gcloud secrets create VITE_FIREBASE_APP_ID --data-file=- --replication-policy=automatic 2>/dev/null || {
            echo -n "$FIREBASE_APP_ID" | gcloud secrets versions add VITE_FIREBASE_APP_ID --data-file=-
        }
    fi

    print_success "Secrets created"
}

# Deploy to Cloud Run
deploy_to_cloud_run() {
    echo ""
    echo "=========================================="
    echo "Deploying to Cloud Run"
    echo "=========================================="

    print_info "Deploying service..."

    # Construct secret flags
    SECRET_FLAGS="--set-secrets=DATABASE_URL=DATABASE_URL:latest,SESSION_SECRET=SESSION_SECRET:latest,ADMIN_EMAILS=ADMIN_EMAILS:latest"

    if [ "$RESEND_API_KEY" != "re_placeholder" ]; then
        SECRET_FLAGS="$SECRET_FLAGS,RESEND_API_KEY=RESEND_API_KEY:latest"
    fi

    if [ -n "$FIREBASE_API_KEY" ]; then
        SECRET_FLAGS="$SECRET_FLAGS,VITE_FIREBASE_API_KEY=VITE_FIREBASE_API_KEY:latest,VITE_FIREBASE_PROJECT_ID=VITE_FIREBASE_PROJECT_ID:latest,VITE_FIREBASE_APP_ID=VITE_FIREBASE_APP_ID:latest"
    fi

    # Deploy
    gcloud run deploy $SERVICE_NAME \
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
        $SECRET_FLAGS \
        --ingress=all \
        --cpu-throttling \
        --quiet

    # Get service URL
    SERVICE_URL=$(gcloud run services describe $SERVICE_NAME --region=$REGION --format="value(status.url)")

    print_success "Deployment complete!"
    print_success "Service URL: $SERVICE_URL"
}

# Run database migrations
run_migrations() {
    echo ""
    echo "=========================================="
    echo "Database Migrations"
    echo "=========================================="

    print_warning "Running database migrations..."
    echo ""
    echo "Option 1: Run locally (if you have Node.js installed)"
    echo "  DATABASE_URL=\"$DATABASE_URL\" npm run db:push"
    echo ""
    echo "Option 2: Use Cloud Shell"
    echo "  1. Go to: https://console.cloud.google.com"
    echo "  2. Click 'Activate Cloud Shell'"
    echo "  3. Run: git clone YOUR_REPO && cd YOUR_REPO && npm install"
    echo "  4. Run: DATABASE_URL=\"$DATABASE_URL\" npm run db:push"
    echo ""

    read -p "Would you like to try running migrations locally? (yes/no): " RUN_LOCAL

    if [ "$RUN_LOCAL" = "yes" ]; then
        print_info "Running migrations..."

        # Need to use Cloud SQL Proxy for local connection
        print_info "Installing Cloud SQL Proxy..."

        # Download cloud-sql-proxy
        if [[ "$OSTYPE" == "darwin"* ]]; then
            curl -o cloud-sql-proxy https://storage.googleapis.com/cloud-sql-connectors/cloud-sql-proxy/v2.8.0/cloud-sql-proxy.darwin.amd64
        else
            curl -o cloud-sql-proxy https://storage.googleapis.com/cloud-sql-connectors/cloud-sql-proxy/v2.8.0/cloud-sql-proxy.linux.amd64
        fi

        chmod +x cloud-sql-proxy

        # Start proxy in background
        ./cloud-sql-proxy $DB_CONNECTION_NAME --port=5432 &
        PROXY_PID=$!

        sleep 5

        # Run migrations
        MIGRATION_DB_URL="postgresql://postgres:$DB_PASSWORD@localhost:5432/school_dismissal"
        DATABASE_URL="$MIGRATION_DB_URL" npm run db:push || {
            print_error "Migration failed"
            kill $PROXY_PID 2>/dev/null
        }

        # Stop proxy
        kill $PROXY_PID 2>/dev/null
        rm cloud-sql-proxy

        print_success "Migrations completed!"
    fi
}

# Save configuration
save_configuration() {
    echo ""
    echo "=========================================="
    echo "Saving Configuration"
    echo "=========================================="

    cat > gcp-config.env <<EOF
# GCP Cloud Run Deployment Configuration
# Generated: $(date)

PROJECT_ID=$PROJECT_ID
SERVICE_NAME=$SERVICE_NAME
REGION=$REGION
DB_TIER=$DB_TIER

# Database
DB_CONNECTION_NAME=$DB_CONNECTION_NAME
DB_PASSWORD=$DB_PASSWORD
DATABASE_URL=$DATABASE_URL

# Secrets
SESSION_SECRET=$SESSION_SECRET

# Application
ADMIN_EMAIL=$ADMIN_EMAIL
RESEND_API_KEY=$RESEND_API_KEY
FIREBASE_API_KEY=$FIREBASE_API_KEY
FIREBASE_PROJECT_ID=$FIREBASE_PROJECT_ID
FIREBASE_APP_ID=$FIREBASE_APP_ID
DOMAIN=$DOMAIN

# Service
SERVICE_URL=$SERVICE_URL
IMAGE_URL=$IMAGE_URL
EOF

    chmod 600 gcp-config.env
    print_success "Configuration saved to gcp-config.env"
}

# Display summary
display_summary() {
    echo ""
    echo "=========================================="
    echo "Deployment Complete! 🎉"
    echo "=========================================="
    echo ""
    echo "Your School Dismissal app is now live!"
    echo ""
    echo "Application URL: $SERVICE_URL"
    echo ""
    echo "Database:"
    echo "  Connection: $DB_CONNECTION_NAME"
    echo "  Username: postgres"
    echo "  Database: school_dismissal"
    echo ""
    echo "Estimated Monthly Cost: ~\$7-15"
    echo "  - Cloud Run: \$2-8 (pay per use)"
    echo "  - Cloud SQL ($DB_TIER): \$7-25"
    echo "  - Free tier: 2 million requests/month"
    echo ""
    echo "Next Steps:"
    echo "  1. Visit your app: $SERVICE_URL"
    echo "  2. Run database migrations (see instructions above)"
    echo "  3. Test authentication and features"
    echo ""

    if [ -n "$DOMAIN" ]; then
        echo "Custom Domain Setup:"
        echo "  gcloud run domain-mappings create \\"
        echo "    --service=$SERVICE_NAME \\"
        echo "    --domain=$DOMAIN \\"
        echo "    --region=$REGION"
        echo ""
    fi

    echo "Management Commands:"
    echo "  View logs:"
    echo "    gcloud run services logs tail $SERVICE_NAME --region=$REGION"
    echo ""
    echo "  Update app:"
    echo "    ./deploy-gcp.sh --update-only"
    echo ""
    echo "  Scale (prevent cold starts):"
    echo "    gcloud run services update $SERVICE_NAME --min-instances=1 --region=$REGION"
    echo ""
    echo "  Monitor costs:"
    echo "    https://console.cloud.google.com/billing"
    echo ""

    print_success "All configuration saved to gcp-config.env"
}

# Update existing deployment
update_deployment() {
    echo "=========================================="
    echo "Updating Existing Deployment"
    echo "=========================================="

    if [ ! -f "gcp-config.env" ]; then
        print_error "gcp-config.env not found. Run full deployment first."
        exit 1
    fi

    source gcp-config.env

    print_info "Building new image..."
    docker build -t school-dismissal:latest .

    IMAGE_URL="$REGION-docker.pkg.dev/$PROJECT_ID/school-dismissal-repo/school-dismissal:latest"
    docker tag school-dismissal:latest $IMAGE_URL

    print_info "Pushing to Artifact Registry..."
    docker push $IMAGE_URL

    print_info "Deploying update..."
    gcloud run deploy $SERVICE_NAME \
        --image=$IMAGE_URL \
        --region=$REGION \
        --platform=managed \
        --quiet

    print_success "Update deployed!"
    SERVICE_URL=$(gcloud run services describe $SERVICE_NAME --region=$REGION --format="value(status.url)")
    echo "Your app is live at: $SERVICE_URL"
}

# Main execution
main() {
    # Check for update flag
    if [ "$1" = "--update-only" ]; then
        update_deployment
        exit 0
    fi

    echo "This script will deploy your School Dismissal app to GCP Cloud Run."
    echo ""
    echo "What will be created:"
    echo "  ✓ Cloud Run service (serverless)"
    echo "  ✓ Cloud SQL PostgreSQL database"
    echo "  ✓ Automatic HTTPS endpoint"
    echo "  ✓ Automated backups"
    echo ""
    echo "Estimated cost: ~\$7-15/month"
    echo "Free tier: 2 million requests/month"
    echo ""
    read -p "Continue? (yes/no): " START

    if [ "$START" != "yes" ]; then
        print_error "Deployment cancelled"
        exit 0
    fi

    check_prerequisites
    setup_project
    get_user_inputs
    enable_apis
    create_database
    setup_artifact_registry
    build_and_push_image
    create_secrets
    deploy_to_cloud_run
    run_migrations
    save_configuration
    display_summary

    echo ""
    print_success "Deployment script completed successfully!"
}

# Run main
main "$@"
