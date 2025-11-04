#!/bin/bash

# School Dismissal Management System - EKS Deployment Script
# This script automates the deployment process to AWS EKS

set -e  # Exit on any error

# Color codes for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Configuration
AWS_REGION="${AWS_REGION:-us-east-1}"
ECR_REGISTRY="${ECR_REGISTRY}"
IMAGE_NAME="school-dismissal"
IMAGE_TAG="${IMAGE_TAG:-latest}"
NAMESPACE="${NAMESPACE:-default}"

# Function to print colored messages
print_info() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check required tools
check_requirements() {
    print_info "Checking required tools..."

    local missing_tools=()

    if ! command -v docker &> /dev/null; then
        missing_tools+=("docker")
    fi

    if ! command -v kubectl &> /dev/null; then
        missing_tools+=("kubectl")
    fi

    if ! command -v aws &> /dev/null; then
        missing_tools+=("aws-cli")
    fi

    if [ ${#missing_tools[@]} -ne 0 ]; then
        print_error "Missing required tools: ${missing_tools[*]}"
        print_error "Please install the missing tools and try again."
        exit 1
    fi

    print_info "All required tools are installed."
}

# Check environment variables
check_env_vars() {
    print_info "Checking environment variables..."

    if [ -z "$ECR_REGISTRY" ]; then
        print_error "ECR_REGISTRY environment variable is not set."
        print_error "Please set it to your ECR registry URL (e.g., 123456789012.dkr.ecr.us-east-1.amazonaws.com)"
        exit 1
    fi

    print_info "Environment variables are set correctly."
}

# Login to ECR
ecr_login() {
    print_info "Logging in to AWS ECR..."
    aws ecr get-login-password --region "$AWS_REGION" | docker login --username AWS --password-stdin "$ECR_REGISTRY"
    print_info "Successfully logged in to ECR."
}

# Build Docker image
build_image() {
    print_info "Building Docker image..."
    docker build -t "$IMAGE_NAME:$IMAGE_TAG" .
    print_info "Docker image built successfully."
}

# Tag and push image
push_image() {
    print_info "Tagging image..."
    docker tag "$IMAGE_NAME:$IMAGE_TAG" "$ECR_REGISTRY/$IMAGE_NAME:$IMAGE_TAG"

    print_info "Pushing image to ECR..."
    docker push "$ECR_REGISTRY/$IMAGE_NAME:$IMAGE_TAG"
    print_info "Image pushed successfully."
}

# Apply Kubernetes manifests
apply_k8s_manifests() {
    print_info "Applying Kubernetes manifests..."

    # Check if secrets exist
    if ! kubectl get secret school-dismissal-secrets -n "$NAMESPACE" &> /dev/null; then
        print_warning "Secret 'school-dismissal-secrets' does not exist."
        print_warning "Please create it from k8s/secret.yaml.template before deploying."
        print_error "Run: kubectl apply -f k8s/secret.yaml -n $NAMESPACE"
        exit 1
    fi

    # Apply ConfigMap
    print_info "Applying ConfigMap..."
    kubectl apply -f k8s/configmap.yaml -n "$NAMESPACE"

    # Update deployment image
    print_info "Updating deployment with new image..."
    sed "s|YOUR_ECR_REGISTRY|$ECR_REGISTRY|g" k8s/deployment.yaml | kubectl apply -f - -n "$NAMESPACE"

    # Apply ingress
    print_info "Applying Ingress..."
    kubectl apply -f k8s/ingress.yaml -n "$NAMESPACE"

    print_info "Kubernetes manifests applied successfully."
}

# Wait for deployment to be ready
wait_for_deployment() {
    print_info "Waiting for deployment to be ready..."
    kubectl rollout status deployment/school-dismissal -n "$NAMESPACE" --timeout=5m
    print_info "Deployment is ready."
}

# Show deployment status
show_status() {
    print_info "Deployment status:"
    kubectl get pods -n "$NAMESPACE" -l app=school-dismissal
    echo ""
    print_info "Service status:"
    kubectl get svc -n "$NAMESPACE" school-dismissal-service
    echo ""
    print_info "Ingress status:"
    kubectl get ingress -n "$NAMESPACE" school-dismissal-ingress
}

# Main deployment flow
main() {
    print_info "Starting deployment of School Dismissal Management System..."
    echo ""

    check_requirements
    check_env_vars
    ecr_login
    build_image
    push_image
    apply_k8s_manifests
    wait_for_deployment

    echo ""
    print_info "Deployment completed successfully!"
    echo ""
    show_status
    echo ""
    print_info "You can check the application logs with:"
    print_info "  kubectl logs -f deployment/school-dismissal -n $NAMESPACE"
}

# Run main function
main
