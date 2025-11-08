#!/bin/bash

# School Dismissal Management System - AWS EKS Deployment Script
# This script automates the deployment process outlined in DEPLOYMENT_GUIDE.md

set -e  # Exit on error

echo "=========================================="
echo "School Dismissal AWS EKS Deployment"
echo "=========================================="
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Configuration
CLUSTER_NAME="school-dismissal-cluster"
REGION="us-east-1"
DB_INSTANCE_ID="school-dismissal-db"
ECR_REPO_NAME="school-dismissal"

# Function to print colored output
print_success() { echo -e "${GREEN}✓ $1${NC}"; }
print_error() { echo -e "${RED}✗ $1${NC}"; }
print_warning() { echo -e "${YELLOW}⚠ $1${NC}"; }
print_info() { echo -e "${YELLOW}ℹ $1${NC}"; }

# Check prerequisites
check_prerequisites() {
    echo "Checking prerequisites..."

    command -v aws >/dev/null 2>&1 || { print_error "aws CLI is required but not installed."; exit 1; }
    command -v eksctl >/dev/null 2>&1 || { print_error "eksctl is required but not installed."; exit 1; }
    command -v kubectl >/dev/null 2>&1 || { print_error "kubectl is required but not installed."; exit 1; }
    command -v helm >/dev/null 2>&1 || { print_error "helm is required but not installed."; exit 1; }
    command -v docker >/dev/null 2>&1 || { print_error "docker is required but not installed."; exit 1; }

    print_success "All prerequisites installed"
}

# Get AWS Account ID
get_aws_account_id() {
    AWS_ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
    print_info "AWS Account ID: $AWS_ACCOUNT_ID"
}

# Save configuration to file
save_config() {
    cat > deployment-config.env <<EOF
# AWS EKS Deployment Configuration
# Generated: $(date)

AWS_ACCOUNT_ID=$AWS_ACCOUNT_ID
CLUSTER_NAME=$CLUSTER_NAME
REGION=$REGION
DB_INSTANCE_ID=$DB_INSTANCE_ID
ECR_REPO_NAME=$ECR_REPO_NAME
VPC_ID=$VPC_ID
RDS_SG_ID=$RDS_SG_ID
DB_PASSWORD=$DB_PASSWORD
DB_ENDPOINT=$DB_ENDPOINT
DATABASE_URL=$DATABASE_URL
ECR_URI=$ECR_URI
SESSION_SECRET=$SESSION_SECRET
CERT_ARN=$CERT_ARN
EOF
    print_success "Configuration saved to deployment-config.env"
}

# Create RDS Database
create_rds_database() {
    echo ""
    echo "=========================================="
    echo "Part 1: Creating RDS PostgreSQL Database"
    echo "=========================================="

    # Get VPC information
    VPC_ID=$(aws ec2 describe-vpcs --filters "Name=is-default,Values=true" --query "Vpcs[0].VpcId" --output text)
    print_info "Using VPC: $VPC_ID"

    SUBNET_IDS=$(aws ec2 describe-subnets --filters "Name=vpc-id,Values=$VPC_ID" --query "Subnets[*].SubnetId" --output text)

    # Create DB subnet group
    print_info "Creating DB subnet group..."
    aws rds create-db-subnet-group \
        --db-subnet-group-name school-dismissal-subnet-group \
        --db-subnet-group-description "Subnet group for school dismissal database" \
        --subnet-ids $SUBNET_IDS \
        --tags Key=Name,Value=school-dismissal-db-subnet 2>/dev/null || print_warning "Subnet group may already exist"

    # Create security group for RDS
    print_info "Creating RDS security group..."
    RDS_SG_ID=$(aws ec2 create-security-group \
        --group-name school-dismissal-rds-sg \
        --description "Security group for School Dismissal RDS" \
        --vpc-id $VPC_ID \
        --query 'GroupId' \
        --output text 2>/dev/null || aws ec2 describe-security-groups --filters "Name=group-name,Values=school-dismissal-rds-sg" --query "SecurityGroups[0].GroupId" --output text)

    print_success "Security Group ID: $RDS_SG_ID"

    # Allow PostgreSQL access from VPC
    VPC_CIDR=$(aws ec2 describe-vpcs --vpc-ids $VPC_ID --query "Vpcs[0].CidrBlock" --output text)
    aws ec2 authorize-security-group-ingress \
        --group-id $RDS_SG_ID \
        --protocol tcp \
        --port 5432 \
        --cidr $VPC_CIDR 2>/dev/null || print_warning "Security rule may already exist"

    # Generate database password
    DB_PASSWORD=$(openssl rand -base64 32)
    print_warning "Database Password (SAVE THIS): $DB_PASSWORD"

    # Create RDS instance
    print_info "Creating RDS instance (this takes 5-10 minutes)..."
    aws rds create-db-instance \
        --db-instance-identifier $DB_INSTANCE_ID \
        --db-instance-class db.t3.micro \
        --engine postgres \
        --engine-version 16.1 \
        --master-username school_admin \
        --master-user-password "$DB_PASSWORD" \
        --allocated-storage 20 \
        --storage-type gp3 \
        --vpc-security-group-ids $RDS_SG_ID \
        --db-subnet-group-name school-dismissal-subnet-group \
        --backup-retention-period 7 \
        --publicly-accessible false \
        --storage-encrypted \
        --tags Key=Name,Value=school-dismissal-db Key=Environment,Value=production 2>/dev/null || print_warning "RDS instance may already exist"

    # Wait for RDS
    print_info "Waiting for RDS to be available..."
    aws rds wait db-instance-available --db-instance-identifier $DB_INSTANCE_ID

    # Get database endpoint
    DB_ENDPOINT=$(aws rds describe-db-instances \
        --db-instance-identifier $DB_INSTANCE_ID \
        --query 'DBInstances[0].Endpoint.Address' \
        --output text)

    DATABASE_URL="postgres://school_admin:$DB_PASSWORD@$DB_ENDPOINT:5432/postgres"

    print_success "Database created successfully!"
    print_info "Database Endpoint: $DB_ENDPOINT"
}

# Create EKS Cluster
create_eks_cluster() {
    echo ""
    echo "=========================================="
    echo "Part 2: Creating EKS Cluster"
    echo "=========================================="

    print_info "Creating EKS cluster (this takes 15-20 minutes)..."

    eksctl create cluster \
        --name $CLUSTER_NAME \
        --region $REGION \
        --nodegroup-name standard-workers \
        --node-type t3.medium \
        --nodes 2 \
        --nodes-min 1 \
        --nodes-max 4 \
        --managed \
        --vpc-nat-mode Single \
        --tags Environment=production,Application=school-dismissal 2>/dev/null || print_warning "Cluster may already exist"

    # Update kubeconfig
    aws eks update-kubeconfig --region $REGION --name $CLUSTER_NAME

    # Get EKS node security group
    EKS_NODE_SG=$(aws eks describe-cluster \
        --name $CLUSTER_NAME \
        --query 'cluster.resourcesVpcConfig.clusterSecurityGroupId' \
        --output text)

    # Allow RDS access from EKS
    print_info "Configuring RDS access from EKS..."
    aws ec2 authorize-security-group-ingress \
        --group-id $RDS_SG_ID \
        --protocol tcp \
        --port 5432 \
        --source-group $EKS_NODE_SG 2>/dev/null || print_warning "Security rule may already exist"

    print_success "EKS cluster created successfully!"
    kubectl get nodes
}

# Install ALB Controller
install_alb_controller() {
    echo ""
    echo "=========================================="
    echo "Part 3: Installing ALB Controller"
    echo "=========================================="

    # Download and create IAM policy
    print_info "Creating IAM policy for ALB controller..."
    curl -so iam_policy.json https://raw.githubusercontent.com/kubernetes-sigs/aws-load-balancer-controller/v2.7.0/docs/install/iam_policy.json

    aws iam create-policy \
        --policy-name AWSLoadBalancerControllerIAMPolicy \
        --policy-document file://iam_policy.json 2>/dev/null || print_warning "IAM policy may already exist"

    rm iam_policy.json

    # Create service account
    print_info "Creating service account..."
    eksctl create iamserviceaccount \
        --cluster=$CLUSTER_NAME \
        --namespace=kube-system \
        --name=aws-load-balancer-controller \
        --attach-policy-arn=arn:aws:iam::$AWS_ACCOUNT_ID:policy/AWSLoadBalancerControllerIAMPolicy \
        --override-existing-serviceaccounts \
        --approve 2>/dev/null || print_warning "Service account may already exist"

    # Install via Helm
    print_info "Installing ALB controller via Helm..."
    helm repo add eks https://aws.github.io/eks-charts
    helm repo update

    helm install aws-load-balancer-controller eks/aws-load-balancer-controller \
        -n kube-system \
        --set clusterName=$CLUSTER_NAME \
        --set serviceAccount.create=false \
        --set serviceAccount.name=aws-load-balancer-controller 2>/dev/null || print_warning "ALB controller may already be installed"

    print_success "ALB controller installed!"
}

# Setup SSL Certificate
setup_ssl_certificate() {
    echo ""
    echo "=========================================="
    echo "Part 4: SSL Certificate Setup"
    echo "=========================================="

    read -p "Enter your domain name (e.g., school.example.com): " DOMAIN

    print_info "Requesting ACM certificate for $DOMAIN..."
    CERT_ARN=$(aws acm request-certificate \
        --domain-name $DOMAIN \
        --validation-method DNS \
        --tags Key=Name,Value=school-dismissal-cert \
        --query CertificateArn \
        --output text 2>/dev/null || aws acm list-certificates --query "CertificateSummaryList[?DomainName=='$DOMAIN'].CertificateArn" --output text)

    print_success "Certificate ARN: $CERT_ARN"

    echo ""
    print_warning "IMPORTANT: You must validate this certificate via DNS!"
    echo "Get validation records with:"
    echo "aws acm describe-certificate --certificate-arn $CERT_ARN --query 'Certificate.DomainValidationOptions[0].ResourceRecord'"
    echo ""
    read -p "Press Enter after you've added the DNS validation record..."
}

# Build and push Docker image
build_and_push_image() {
    echo ""
    echo "=========================================="
    echo "Part 5: Building and Pushing Docker Image"
    echo "=========================================="

    # Create ECR repository
    print_info "Creating ECR repository..."
    aws ecr create-repository \
        --repository-name $ECR_REPO_NAME \
        --region $REGION \
        --image-scanning-configuration scanOnPush=true \
        --tags Key=Application,Value=school-dismissal 2>/dev/null || print_warning "ECR repository may already exist"

    # Get ECR URI
    ECR_URI=$(aws ecr describe-repositories \
        --repository-names $ECR_REPO_NAME \
        --query 'repositories[0].repositoryUri' \
        --output text)

    print_success "ECR URI: $ECR_URI"

    # Authenticate Docker
    print_info "Authenticating Docker to ECR..."
    aws ecr get-login-password --region $REGION | docker login --username AWS --password-stdin $ECR_URI

    # Build image
    print_info "Building Docker image..."
    docker build -t school-dismissal:latest .

    # Tag and push
    print_info "Pushing image to ECR..."
    docker tag school-dismissal:latest $ECR_URI:latest
    docker tag school-dismissal:latest $ECR_URI:v1.0.0
    docker push $ECR_URI:latest
    docker push $ECR_URI:v1.0.0

    print_success "Image pushed successfully!"
}

# Configure Kubernetes manifests
configure_k8s_manifests() {
    echo ""
    echo "=========================================="
    echo "Part 6: Configuring Kubernetes Manifests"
    echo "=========================================="

    # Generate session secret
    SESSION_SECRET=$(openssl rand -base64 64)

    print_warning "Please configure the following files before deploying:"
    echo ""
    echo "1. Create k8s/secret.yaml from template:"
    echo "   cp k8s/secret.yaml.template k8s/secret.yaml"
    echo ""
    echo "2. Add these values to k8s/secret.yaml:"
    echo "   DATABASE_URL: $DATABASE_URL"
    echo "   SESSION_SECRET: $SESSION_SECRET"
    echo ""
    echo "3. Update k8s/deployment.yaml line 20 with:"
    echo "   image: $ECR_URI:latest"
    echo ""
    echo "4. Update k8s/ingress.yaml:"
    echo "   - Line 12: certificate-arn: $CERT_ARN"
    echo "   - Line 25: host: $DOMAIN"
    echo ""

    read -p "Press Enter after you've configured these files..."
}

# Deploy to Kubernetes
deploy_to_kubernetes() {
    echo ""
    echo "=========================================="
    echo "Part 7: Deploying to Kubernetes"
    echo "=========================================="

    print_info "Applying Kubernetes manifests..."
    kubectl apply -f k8s/configmap.yaml
    kubectl apply -f k8s/secret.yaml
    kubectl apply -f k8s/deployment.yaml
    kubectl apply -f k8s/ingress.yaml

    print_info "Waiting for pods to be ready..."
    kubectl wait --for=condition=ready pod -l app=school-dismissal --timeout=300s

    # Run database migrations
    print_info "Running database migrations..."
    POD_NAME=$(kubectl get pods -l app=school-dismissal -o jsonpath='{.items[0].metadata.name}')
    kubectl exec -it $POD_NAME -- npm run db:push

    # Get ALB DNS
    print_info "Waiting for load balancer to be provisioned..."
    sleep 30
    ALB_DNS=$(kubectl get ingress school-dismissal-ingress -o jsonpath='{.status.loadBalancer.ingress[0].hostname}')

    print_success "Deployment complete!"
    echo ""
    echo "=========================================="
    echo "Deployment Information"
    echo "=========================================="
    echo "Load Balancer DNS: $ALB_DNS"
    echo "Your app will be accessible at: https://$DOMAIN"
    echo ""
    echo "Next steps:"
    echo "1. Add a CNAME record in your DNS:"
    echo "   $DOMAIN -> $ALB_DNS"
    echo "2. Wait for DNS propagation (5-30 minutes)"
    echo "3. Visit https://$DOMAIN"
}

# Main execution
main() {
    echo "This script will deploy your School Dismissal app to AWS EKS."
    echo "It will create:"
    echo "  - RDS PostgreSQL database"
    echo "  - EKS cluster with 2 nodes"
    echo "  - Application Load Balancer"
    echo "  - SSL certificate"
    echo ""
    print_warning "Estimated cost: ~\$178/month"
    echo ""
    read -p "Do you want to continue? (yes/no): " CONTINUE

    if [ "$CONTINUE" != "yes" ]; then
        print_error "Deployment cancelled."
        exit 0
    fi

    check_prerequisites
    get_aws_account_id
    create_rds_database
    create_eks_cluster
    install_alb_controller
    setup_ssl_certificate
    build_and_push_image
    configure_k8s_manifests
    deploy_to_kubernetes
    save_config

    echo ""
    print_success "All done! Your School Dismissal app is deployed to AWS EKS."
    print_info "Configuration saved to deployment-config.env"
}

# Run main function
main
