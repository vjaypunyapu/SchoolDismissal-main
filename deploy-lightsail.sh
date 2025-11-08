#!/bin/bash

# School Dismissal - AWS Lightsail Deployment Script
# Cost: $17-35/month (vs $178/month for EKS)

set -e

# Configuration
SERVICE_NAME="school-dismissal"
DB_NAME="school-dismissal-db"
REGION="us-east-1"
CONTAINER_POWER="small"    # Options: micro ($7), small ($10), medium ($20), large ($40)
DB_PLAN="medium_1_0"       # medium_1_0 = $15/month, medium_2_0 = $30/month

echo "========================================"
echo "AWS Lightsail Deployment"
echo "Cost: ~$25/month"
echo "========================================"
echo ""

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

# Check prerequisites
check_prerequisites() {
    echo "Checking prerequisites..."

    command -v aws >/dev/null 2>&1 || {
        print_error "AWS CLI is required but not installed."
        echo "Install with: brew install awscli"
        exit 1
    }

    command -v docker >/dev/null 2>&1 || {
        print_error "Docker is required but not installed."
        echo "Install from: https://www.docker.com/get-started"
        exit 1
    }

    # Check if Docker is running
    docker ps >/dev/null 2>&1 || {
        print_error "Docker is not running. Please start Docker Desktop."
        exit 1
    }

    # Check AWS credentials
    aws sts get-caller-identity >/dev/null 2>&1 || {
        print_error "AWS credentials not configured."
        echo "Run: aws configure"
        exit 1
    }

    print_success "All prerequisites installed"
}

# Get user inputs
get_user_inputs() {
    echo ""
    echo "=========================================="
    echo "Configuration"
    echo "=========================================="

    # Domain
    read -p "Enter your domain name (or press Enter to use Lightsail default): " DOMAIN
    if [ -z "$DOMAIN" ]; then
        DOMAIN="$SERVICE_NAME.$REGION.cs.amazonlightsail.com"
        print_info "Will use Lightsail default domain"
    fi

    # Admin email
    read -p "Enter admin email address: " ADMIN_EMAIL
    while [ -z "$ADMIN_EMAIL" ]; do
        print_warning "Admin email is required"
        read -p "Enter admin email address: " ADMIN_EMAIL
    done

    # Resend API key
    read -p "Enter Resend API key (or press Enter to skip): " RESEND_API_KEY
    if [ -z "$RESEND_API_KEY" ]; then
        RESEND_API_KEY="re_placeholder"
        print_warning "Email notifications will not work without Resend API key"
        print_info "Get one at: https://resend.com/api-keys"
    fi

    # Firebase credentials
    read -p "Enter Firebase API key (or press Enter to skip): " FIREBASE_API_KEY
    read -p "Enter Firebase Project ID (or press Enter to skip): " FIREBASE_PROJECT_ID
    read -p "Enter Firebase App ID (or press Enter to skip): " FIREBASE_APP_ID

    if [ -z "$FIREBASE_API_KEY" ]; then
        print_warning "Firebase authentication will not work without credentials"
        print_info "Get them at: https://console.firebase.google.com/"
    fi

    # Email from
    if [ "$DOMAIN" != "$SERVICE_NAME.$REGION.cs.amazonlightsail.com" ]; then
        EMAIL_FROM="School Dismissal <noreply@$DOMAIN>"
    else
        EMAIL_FROM="School Dismissal <noreply@example.com>"
    fi

    # Confirm
    echo ""
    echo "Configuration:"
    echo "  Domain: $DOMAIN"
    echo "  Admin Email: $ADMIN_EMAIL"
    echo "  Container Size: $CONTAINER_POWER"
    echo "  Database Plan: $DB_PLAN"
    echo ""
    read -p "Continue with this configuration? (yes/no): " CONFIRM
    if [ "$CONFIRM" != "yes" ]; then
        print_error "Deployment cancelled"
        exit 0
    fi
}

# Create database
create_database() {
    echo ""
    echo "=========================================="
    echo "Creating PostgreSQL Database"
    echo "=========================================="

    # Generate secure password
    DB_PASSWORD=$(openssl rand -base64 32 | tr -d "=+/" | cut -c1-25)

    print_info "Creating database (this takes 5-10 minutes)..."

    aws lightsail create-relational-database \
        --relational-database-name $DB_NAME \
        --relational-database-blueprint-id postgres_16 \
        --relational-database-bundle-id $DB_PLAN \
        --master-database-name postgres \
        --master-username school_admin \
        --master-user-password "$DB_PASSWORD" \
        --publicly-accessible \
        --backup-retention-enabled \
        --preferred-backup-window "03:00-04:00" \
        --preferred-maintenance-window "mon:04:00-mon:05:00" \
        --region $REGION \
        --tags key=Application,value=school-dismissal 2>/dev/null || {
        print_warning "Database may already exist"

        # Check if it exists
        DB_EXISTS=$(aws lightsail get-relational-database \
            --relational-database-name $DB_NAME \
            --region $REGION 2>/dev/null || echo "")

        if [ -z "$DB_EXISTS" ]; then
            print_error "Failed to create database"
            exit 1
        fi

        print_info "Using existing database"
        read -p "Enter existing database password: " DB_PASSWORD
    }

    print_info "Waiting for database to be available..."

    # Wait for database to be ready
    while true; do
        STATUS=$(aws lightsail get-relational-database \
            --relational-database-name $DB_NAME \
            --region $REGION \
            --query 'relationalDatabase.state' \
            --output text 2>/dev/null || echo "pending")

        if [ "$STATUS" = "available" ]; then
            print_success "Database is ready!"
            break
        fi

        echo "  Status: $STATUS (waiting...)"
        sleep 30
    done

    # Get database endpoint
    DB_ENDPOINT=$(aws lightsail get-relational-database \
        --relational-database-name $DB_NAME \
        --region $REGION \
        --query 'relationalDatabase.masterEndpoint.address' \
        --output text)

    DATABASE_URL="postgres://school_admin:$DB_PASSWORD@$DB_ENDPOINT:5432/postgres"

    print_success "Database endpoint: $DB_ENDPOINT"
}

# Create container service
create_container_service() {
    echo ""
    echo "=========================================="
    echo "Creating Container Service"
    echo "=========================================="

    print_info "Creating container service..."

    aws lightsail create-container-service \
        --service-name $SERVICE_NAME \
        --power $CONTAINER_POWER \
        --scale 1 \
        --region $REGION \
        --tags key=Application,value=school-dismissal 2>/dev/null || {
        print_warning "Container service may already exist"
    }

    print_info "Waiting for service to be ready (2-3 minutes)..."
    sleep 30

    while true; do
        STATUS=$(aws lightsail get-container-services \
            --service-name $SERVICE_NAME \
            --region $REGION \
            --query 'containerServices[0].state' \
            --output text 2>/dev/null || echo "pending")

        if [ "$STATUS" = "READY" ] || [ "$STATUS" = "RUNNING" ]; then
            print_success "Container service is ready!"
            break
        fi

        echo "  Status: $STATUS (waiting...)"
        sleep 20
    done
}

# Build and push Docker image
build_and_push_image() {
    echo ""
    echo "=========================================="
    echo "Building and Pushing Docker Image"
    echo "=========================================="

    print_info "Building Docker image..."
    docker build -t school-dismissal:latest .

    print_info "Pushing image to Lightsail (this may take a few minutes)..."
    PUSH_OUTPUT=$(aws lightsail push-container-image \
        --service-name $SERVICE_NAME \
        --label school-dismissal \
        --image school-dismissal:latest \
        --region $REGION 2>&1)

    # Extract image name from output
    IMAGE_NAME=$(echo "$PUSH_OUTPUT" | grep "Refer to this image as" | awk '{print $NF}' | tr -d '"')

    if [ -z "$IMAGE_NAME" ]; then
        print_error "Failed to extract image name"
        echo "$PUSH_OUTPUT"
        exit 1
    fi

    print_success "Image pushed: $IMAGE_NAME"
}

# Generate secrets
generate_secrets() {
    echo ""
    echo "=========================================="
    echo "Generating Secrets"
    echo "=========================================="

    SESSION_SECRET=$(openssl rand -base64 64)

    print_success "Session secret generated"
}

# Create deployment
create_deployment() {
    echo ""
    echo "=========================================="
    echo "Deploying Application"
    echo "=========================================="

    # Determine APP_URL
    if [ "$DOMAIN" = "$SERVICE_NAME.$REGION.cs.amazonlightsail.com" ]; then
        APP_URL="https://$SERVICE_NAME.$REGION.cs.amazonlightsail.com"
    else
        APP_URL="https://$DOMAIN"
    fi

    # Create deployment JSON
    cat > /tmp/lightsail-deployment.json <<EOF
{
  "serviceName": "$SERVICE_NAME",
  "containers": {
    "app": {
      "image": "$IMAGE_NAME",
      "ports": {
        "5001": "HTTP"
      },
      "environment": {
        "NODE_ENV": "production",
        "PORT": "5001",
        "DATABASE_URL": "$DATABASE_URL",
        "SESSION_SECRET": "$SESSION_SECRET",
        "ADMIN_EMAILS": "$ADMIN_EMAIL",
        "RESEND_API_KEY": "$RESEND_API_KEY",
        "VITE_FIREBASE_API_KEY": "${FIREBASE_API_KEY:-placeholder}",
        "VITE_FIREBASE_PROJECT_ID": "${FIREBASE_PROJECT_ID:-placeholder}",
        "VITE_FIREBASE_APP_ID": "${FIREBASE_APP_ID:-placeholder}",
        "EMAIL_FROM": "$EMAIL_FROM",
        "APP_URL": "$APP_URL"
      }
    }
  },
  "publicEndpoint": {
    "containerName": "app",
    "containerPort": 5001,
    "healthCheck": {
      "healthyThreshold": 2,
      "unhealthyThreshold": 2,
      "timeoutSeconds": 10,
      "intervalSeconds": 30,
      "path": "/api/health",
      "successCodes": "200-299"
    }
  }
}
EOF

    print_info "Creating deployment..."
    aws lightsail create-container-service-deployment \
        --cli-input-json file:///tmp/lightsail-deployment.json \
        --region $REGION >/dev/null

    print_success "Deployment initiated"
    print_info "Waiting for deployment to complete (2-3 minutes)..."

    sleep 60

    # Wait for deployment
    while true; do
        DEPLOY_STATUS=$(aws lightsail get-container-services \
            --service-name $SERVICE_NAME \
            --region $REGION \
            --query 'containerServices[0].state' \
            --output text)

        if [ "$DEPLOY_STATUS" = "RUNNING" ]; then
            print_success "Deployment complete!"
            break
        fi

        echo "  Status: $DEPLOY_STATUS (waiting...)"
        sleep 20
    done

    # Get the URL
    SERVICE_URL=$(aws lightsail get-container-services \
        --service-name $SERVICE_NAME \
        --region $REGION \
        --query 'containerServices[0].url' \
        --output text)

    print_success "Application is live at: https://$SERVICE_URL"
}

# Run database migrations
run_migrations() {
    echo ""
    echo "=========================================="
    echo "Database Migrations"
    echo "=========================================="

    print_warning "You need to run database migrations manually"
    echo ""
    echo "Option 1: Use a temporary VM"
    echo "  1. Create a small EC2 instance or use Cloud9"
    echo "  2. Install Node.js and npm"
    echo "  3. Clone your repo and run: npm install && npm run db:push"
    echo ""
    echo "Option 2: Run locally (if database is publicly accessible)"
    echo "  DATABASE_URL=\"$DATABASE_URL\" npm run db:push"
    echo ""
    read -p "Would you like to try running migrations locally? (yes/no): " RUN_LOCAL

    if [ "$RUN_LOCAL" = "yes" ]; then
        print_info "Running migrations..."
        DATABASE_URL="$DATABASE_URL" npm run db:push || {
            print_error "Migration failed. You may need to run it manually."
        }
    fi
}

# Save configuration
save_configuration() {
    echo ""
    echo "=========================================="
    echo "Saving Configuration"
    echo "=========================================="

    cat > lightsail-config.env <<EOF
# AWS Lightsail Deployment Configuration
# Generated: $(date)

SERVICE_NAME=$SERVICE_NAME
DB_NAME=$DB_NAME
REGION=$REGION
CONTAINER_POWER=$CONTAINER_POWER
DB_PLAN=$DB_PLAN

# Database
DB_ENDPOINT=$DB_ENDPOINT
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
EMAIL_FROM=$EMAIL_FROM
APP_URL=$APP_URL
DOMAIN=$DOMAIN

# Service URL
SERVICE_URL=$SERVICE_URL
EOF

    chmod 600 lightsail-config.env
    print_success "Configuration saved to lightsail-config.env"

    # Also save deployment JSON for future updates
    cp /tmp/lightsail-deployment.json ./lightsail-deployment.json
    print_success "Deployment config saved to lightsail-deployment.json"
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
    echo "Application URL: https://$SERVICE_URL"
    echo ""
    echo "Database:"
    echo "  Endpoint: $DB_ENDPOINT"
    echo "  Username: school_admin"
    echo "  Password: $DB_PASSWORD"
    echo "  Database: postgres"
    echo ""
    echo "Monthly Cost: ~\$25"
    echo "  - Container ($CONTAINER_POWER): \$10"
    echo "  - Database ($DB_PLAN): \$15"
    echo ""

    if [ "$DOMAIN" != "$SERVICE_NAME.$REGION.cs.amazonlightsail.com" ]; then
        echo "Custom Domain Setup:"
        echo "  1. Go to Lightsail console"
        echo "  2. Select your container service"
        echo "  3. Go to 'Custom domains' tab"
        echo "  4. Create and attach SSL certificate"
        echo "  5. Add CNAME record: $DOMAIN -> $SERVICE_URL"
        echo ""
    fi

    echo "Next Steps:"
    echo "  1. Visit your app at: https://$SERVICE_URL"
    echo "  2. Run database migrations (see instructions above)"
    echo "  3. Test authentication and features"
    echo ""
    echo "Management Commands:"
    echo "  View logs:"
    echo "    aws lightsail get-container-log --service-name $SERVICE_NAME --container-name app"
    echo ""
    echo "  Update app:"
    echo "    1. Make your code changes"
    echo "    2. Run: ./deploy-lightsail.sh --update-only"
    echo ""
    echo "  Scale up:"
    echo "    aws lightsail update-container-service --service-name $SERVICE_NAME --scale 2"
    echo ""

    print_success "All configuration saved to lightsail-config.env"
}

# Update existing deployment
update_deployment() {
    echo "=========================================="
    echo "Updating Existing Deployment"
    echo "=========================================="

    if [ ! -f "lightsail-config.env" ]; then
        print_error "lightsail-config.env not found. Run full deployment first."
        exit 1
    fi

    source lightsail-config.env

    print_info "Building new image..."
    docker build -t school-dismissal:latest .

    print_info "Pushing to Lightsail..."
    PUSH_OUTPUT=$(aws lightsail push-container-image \
        --service-name $SERVICE_NAME \
        --label school-dismissal \
        --image school-dismissal:latest \
        --region $REGION 2>&1)

    IMAGE_NAME=$(echo "$PUSH_OUTPUT" | grep "Refer to this image as" | awk '{print $NF}' | tr -d '"')

    # Update deployment JSON with new image
    sed -i.bak "s|\"image\": \".*\"|\"image\": \"$IMAGE_NAME\"|" lightsail-deployment.json

    print_info "Deploying update..."
    aws lightsail create-container-service-deployment \
        --cli-input-json file://lightsail-deployment.json \
        --region $REGION >/dev/null

    print_success "Update deployed! Wait 2-3 minutes for it to go live."
}

# Main execution
main() {
    # Check for update flag
    if [ "$1" = "--update-only" ]; then
        update_deployment
        exit 0
    fi

    echo "This script will deploy your School Dismissal app to AWS Lightsail."
    echo ""
    echo "What will be created:"
    echo "  ✓ PostgreSQL database (managed)"
    echo "  ✓ Container service (Docker)"
    echo "  ✓ Public HTTPS endpoint"
    echo "  ✓ Automated backups"
    echo ""
    echo "Estimated cost: ~\$25/month"
    echo ""
    read -p "Continue? (yes/no): " START

    if [ "$START" != "yes" ]; then
        print_error "Deployment cancelled"
        exit 0
    fi

    check_prerequisites
    get_user_inputs
    create_database
    create_container_service
    build_and_push_image
    generate_secrets
    create_deployment
    run_migrations
    save_configuration
    display_summary

    echo ""
    print_success "Deployment script completed successfully!"
}

# Run main
main "$@"
