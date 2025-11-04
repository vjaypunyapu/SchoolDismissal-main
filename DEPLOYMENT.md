# School Dismissal Management System - AWS EKS Deployment Guide

This guide walks you through deploying the School Dismissal Management System to AWS EKS (Elastic Kubernetes Service).

## Prerequisites

Before you begin, ensure you have the following:

### Required Tools
- Docker (for building container images)
- kubectl (Kubernetes command-line tool)
- AWS CLI (configured with your credentials)
- eksctl (optional, for creating EKS clusters)

### AWS Resources
- An AWS account with appropriate permissions
- An EKS cluster up and running
- An ECR (Elastic Container Registry) repository
- An RDS PostgreSQL database (or external PostgreSQL instance)
- (Optional) ACM certificate for HTTPS

## Quick Start

If you already have all prerequisites configured, you can deploy using the automated script:

```bash
# Set required environment variables
export ECR_REGISTRY="123456789012.dkr.ecr.us-east-1.amazonaws.com"
export AWS_REGION="us-east-1"

# Run the deployment script
./deploy.sh
```

## Detailed Step-by-Step Guide

### Step 1: Create an EKS Cluster

If you don't have an EKS cluster yet, create one using eksctl:

```bash
eksctl create cluster \
  --name school-dismissal-cluster \
  --region us-east-1 \
  --node-type t3.medium \
  --nodes 2 \
  --nodes-min 2 \
  --nodes-max 4 \
  --managed
```

Update your kubeconfig:

```bash
aws eks update-kubeconfig --name school-dismissal-cluster --region us-east-1
```

Verify connection:

```bash
kubectl get nodes
```

### Step 2: Install AWS Load Balancer Controller

The AWS Load Balancer Controller is required for the Ingress to work:

```bash
# Download IAM policy
curl -o iam-policy.json https://raw.githubusercontent.com/kubernetes-sigs/aws-load-balancer-controller/v2.7.0/docs/install/iam_policy.json

# Create IAM policy
aws iam create-policy \
  --policy-name AWSLoadBalancerControllerIAMPolicy \
  --policy-document file://iam-policy.json

# Create service account
eksctl create iamserviceaccount \
  --cluster=school-dismissal-cluster \
  --namespace=kube-system \
  --name=aws-load-balancer-controller \
  --attach-policy-arn=arn:aws:iam::<ACCOUNT_ID>:policy/AWSLoadBalancerControllerIAMPolicy \
  --approve

# Install the controller using Helm
helm repo add eks https://aws.github.io/eks-charts
helm repo update

helm install aws-load-balancer-controller eks/aws-load-balancer-controller \
  -n kube-system \
  --set clusterName=school-dismissal-cluster \
  --set serviceAccount.create=false \
  --set serviceAccount.name=aws-load-balancer-controller
```

### Step 3: Create ECR Repository

Create an ECR repository to store your Docker images:

```bash
aws ecr create-repository \
  --repository-name school-dismissal \
  --region us-east-1
```

Note the repository URI (e.g., `123456789012.dkr.ecr.us-east-1.amazonaws.com/school-dismissal`).

### Step 4: Set Up Database

Create an RDS PostgreSQL instance:

```bash
aws rds create-db-instance \
  --db-instance-identifier school-dismissal-db \
  --db-instance-class db.t3.micro \
  --engine postgres \
  --master-username postgres \
  --master-user-password <YOUR_SECURE_PASSWORD> \
  --allocated-storage 20 \
  --vpc-security-group-ids <YOUR_SECURITY_GROUP> \
  --db-subnet-group-name <YOUR_DB_SUBNET_GROUP> \
  --backup-retention-period 7 \
  --publicly-accessible false
```

Wait for the database to be available and note the endpoint URL.

### Step 5: Configure Kubernetes Secrets

Create a `k8s/secret.yaml` file from the template:

```bash
cp k8s/secret.yaml.template k8s/secret.yaml
```

Edit `k8s/secret.yaml` and fill in your actual values:

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: school-dismissal-secrets
  namespace: default
type: Opaque
stringData:
  DATABASE_URL: "postgres://postgres:YOUR_PASSWORD@your-db-endpoint.rds.amazonaws.com:5432/school_dismissal"
  SESSION_SECRET: "<generate with: openssl rand -base64 64>"
  ADMIN_EMAILS: "admin1@school.edu,admin2@school.edu"
  RESEND_API_KEY: "re_xxxxxxxxxxxx"
  VITE_FIREBASE_API_KEY: "AIzaSyXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX"
  VITE_FIREBASE_PROJECT_ID: "your-project-id"
  VITE_FIREBASE_APP_ID: "1:xxxxxxxxxxxx:web:xxxxxxxxxxxx"
```

Apply the secret:

```bash
kubectl apply -f k8s/secret.yaml
```

**IMPORTANT**: Do NOT commit `k8s/secret.yaml` to version control. Add it to `.gitignore`.

### Step 6: Update ConfigMap

Edit `k8s/configmap.yaml` to set your domain and other non-sensitive configuration:

```yaml
data:
  NODE_ENV: "production"
  PORT: "5001"
  EMAIL_FROM: "School Dismissal <noreply@yourdomain.com>"
  APP_URL: "https://yourdomain.com"
```

Apply the ConfigMap:

```bash
kubectl apply -f k8s/configmap.yaml
```

### Step 7: Update Ingress Configuration

Edit `k8s/ingress.yaml` to set your domain and ACM certificate ARN:

```yaml
metadata:
  annotations:
    alb.ingress.kubernetes.io/certificate-arn: arn:aws:acm:us-east-1:123456789012:certificate/xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
spec:
  rules:
  - host: yourdomain.com  # Change to your actual domain
```

### Step 8: Build and Push Docker Image

Set environment variables:

```bash
export ECR_REGISTRY="123456789012.dkr.ecr.us-east-1.amazonaws.com"
export AWS_REGION="us-east-1"
```

Login to ECR:

```bash
aws ecr get-login-password --region $AWS_REGION | docker login --username AWS --password-stdin $ECR_REGISTRY
```

Build the Docker image:

```bash
docker build -t school-dismissal:latest .
```

Tag and push to ECR:

```bash
docker tag school-dismissal:latest $ECR_REGISTRY/school-dismissal:latest
docker push $ECR_REGISTRY/school-dismissal:latest
```

### Step 9: Update Deployment Manifest

Edit `k8s/deployment.yaml` and replace `YOUR_ECR_REGISTRY` with your actual ECR registry URL:

```yaml
spec:
  containers:
  - name: school-dismissal
    image: 123456789012.dkr.ecr.us-east-1.amazonaws.com/school-dismissal:latest
```

### Step 10: Deploy to Kubernetes

Apply all Kubernetes manifests:

```bash
kubectl apply -f k8s/configmap.yaml
kubectl apply -f k8s/deployment.yaml
kubectl apply -f k8s/ingress.yaml
```

Check deployment status:

```bash
kubectl get pods
kubectl get svc
kubectl get ingress
```

Wait for the deployment to be ready:

```bash
kubectl rollout status deployment/school-dismissal
```

### Step 11: Configure DNS

Get the Load Balancer URL:

```bash
kubectl get ingress school-dismissal-ingress -o jsonpath='{.status.loadBalancer.ingress[0].hostname}'
```

Create a CNAME record in your DNS provider pointing your domain to this Load Balancer URL.

### Step 12: Run Database Migrations

If you need to run migrations, you can do so via a kubectl exec command:

```bash
# Get the pod name
POD_NAME=$(kubectl get pods -l app=school-dismissal -o jsonpath='{.items[0].metadata.name}')

# Run migrations
kubectl exec -it $POD_NAME -- npm run db:push
```

## Automated Deployment Script

For subsequent deployments, use the automated script:

```bash
export ECR_REGISTRY="123456789012.dkr.ecr.us-east-1.amazonaws.com"
export AWS_REGION="us-east-1"
./deploy.sh
```

The script will:
1. Check all required tools are installed
2. Login to ECR
3. Build the Docker image
4. Push to ECR
5. Apply Kubernetes manifests
6. Wait for deployment to be ready
7. Show deployment status

## Monitoring and Logs

### View application logs

```bash
kubectl logs -f deployment/school-dismissal
```

### View logs for a specific pod

```bash
kubectl logs -f <pod-name>
```

### Check pod status

```bash
kubectl get pods -w
```

### Describe a pod (for debugging)

```bash
kubectl describe pod <pod-name>
```

### Check resource usage

```bash
kubectl top pods
kubectl top nodes
```

## Scaling

### Manual scaling

```bash
kubectl scale deployment school-dismissal --replicas=3
```

### Auto-scaling (Horizontal Pod Autoscaler)

```bash
kubectl autoscale deployment school-dismissal \
  --cpu-percent=70 \
  --min=2 \
  --max=10
```

## Rolling Updates

To deploy a new version:

```bash
# Build and push new image with a version tag
docker build -t school-dismissal:v1.1.0 .
docker tag school-dismissal:v1.1.0 $ECR_REGISTRY/school-dismissal:v1.1.0
docker push $ECR_REGISTRY/school-dismissal:v1.1.0

# Update deployment
kubectl set image deployment/school-dismissal \
  school-dismissal=$ECR_REGISTRY/school-dismissal:v1.1.0

# Check rollout status
kubectl rollout status deployment/school-dismissal
```

## Rollback

If something goes wrong:

```bash
kubectl rollout undo deployment/school-dismissal
```

## Health Checks

The application exposes a health check endpoint at `/api/health`:

```bash
# From inside the cluster
kubectl run -it --rm debug --image=curlimages/curl --restart=Never -- \
  curl http://school-dismissal-service/api/health

# From outside (after DNS is configured)
curl https://yourdomain.com/api/health
```

## Troubleshooting

### Pods not starting

```bash
kubectl describe pod <pod-name>
kubectl logs <pod-name>
```

### Ingress not creating Load Balancer

```bash
kubectl describe ingress school-dismissal-ingress
kubectl logs -n kube-system deployment/aws-load-balancer-controller
```

### Database connection issues

Check that:
- Database security group allows inbound traffic from EKS worker nodes
- DATABASE_URL is correct in the secret
- Database is accessible from within the cluster

### Image pull errors

```bash
# Verify ECR repository exists
aws ecr describe-repositories --repository-names school-dismissal

# Check if image was pushed
aws ecr list-images --repository-name school-dismissal
```

## Security Best Practices

1. **Never commit secrets** - Always use Kubernetes Secrets for sensitive data
2. **Use IAM roles** - Configure IRSA (IAM Roles for Service Accounts) for AWS resource access
3. **Network policies** - Implement network policies to restrict pod-to-pod communication
4. **Update regularly** - Keep dependencies and base images up to date
5. **Enable audit logging** - Enable EKS cluster audit logging
6. **Use private subnets** - Run worker nodes in private subnets
7. **Limit image sources** - Only pull images from trusted registries

## Cost Optimization

1. Use spot instances for non-critical workloads
2. Right-size your pods (adjust CPU/memory requests and limits)
3. Use Cluster Autoscaler to scale down during low usage
4. Consider using AWS Fargate for serverless container execution
5. Use ECR lifecycle policies to clean up old images

## Cleanup

To delete all resources:

```bash
# Delete Kubernetes resources
kubectl delete -f k8s/ingress.yaml
kubectl delete -f k8s/deployment.yaml
kubectl delete -f k8s/configmap.yaml
kubectl delete -f k8s/secret.yaml

# Delete EKS cluster (if desired)
eksctl delete cluster --name school-dismissal-cluster
```

## Support

For issues or questions:
- Check the application logs: `kubectl logs -f deployment/school-dismissal`
- Review EKS cluster events: `kubectl get events --sort-by='.lastTimestamp'`
- Check AWS CloudWatch for detailed metrics and logs
