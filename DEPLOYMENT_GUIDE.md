# AWS EKS Deployment Guide - School Dismissal Management System

Complete step-by-step guide to deploy the School Dismissal Management System to AWS EKS with RDS PostgreSQL.

## Prerequisites

Install these tools on your local machine:

```bash
# AWS CLI
curl "https://awscli.amazonaws.com/AWSCLIV2.pkg" -o "AWSCLIV2.pkg"
sudo installer -pkg AWSCLIV2.pkg -target /

# eksctl
brew tap weaveworks/tap
brew install weaveworks/tap/eksctl

# kubectl
brew install kubectl

# Helm
brew install helm

# Docker (if not already installed)
brew install --cask docker
```

Configure AWS CLI:
```bash
aws configure
# Enter your:
# - AWS Access Key ID
# - AWS Secret Access Key
# - Default region (e.g., us-east-1)
# - Default output format (json)
```

## Architecture Overview

```
Internet
    ↓
Route 53 (DNS)
    ↓
Application Load Balancer (ALB)
    ↓
EKS Cluster
    ↓
2x App Pods (Node.js)
    ↓
RDS PostgreSQL
```

---

## Part 1: Database Setup (RDS PostgreSQL)

### Step 1.1: Create RDS Subnet Group

```bash
# Get your default VPC ID
VPC_ID=$(aws ec2 describe-vpcs --filters "Name=is-default,Values=true" --query "Vpcs[0].VpcId" --output text)
echo "VPC ID: $VPC_ID"

# Get subnet IDs (need at least 2 in different AZs)
SUBNET_IDS=$(aws ec2 describe-subnets --filters "Name=vpc-id,Values=$VPC_ID" --query "Subnets[*].SubnetId" --output text)
echo "Subnet IDs: $SUBNET_IDS"

# Create DB subnet group
aws rds create-db-subnet-group \
  --db-subnet-group-name school-dismissal-subnet-group \
  --db-subnet-group-description "Subnet group for school dismissal database" \
  --subnet-ids $SUBNET_IDS \
  --tags Key=Name,Value=school-dismissal-db-subnet
```

### Step 1.2: Create Security Group for RDS

```bash
# Create security group for RDS
RDS_SG_ID=$(aws ec2 create-security-group \
  --group-name school-dismissal-rds-sg \
  --description "Security group for School Dismissal RDS" \
  --vpc-id $VPC_ID \
  --query 'GroupId' \
  --output text)

echo "RDS Security Group ID: $RDS_SG_ID"

# Allow PostgreSQL access from anywhere in VPC (we'll restrict this after creating EKS)
VPC_CIDR=$(aws ec2 describe-vpcs --vpc-ids $VPC_ID --query "Vpcs[0].CidrBlock" --output text)

aws ec2 authorize-security-group-ingress \
  --group-id $RDS_SG_ID \
  --protocol tcp \
  --port 5432 \
  --cidr $VPC_CIDR
```

### Step 1.3: Create RDS PostgreSQL Instance

```bash
# Generate a secure password (save this!)
DB_PASSWORD=$(openssl rand -base64 32)
echo "Database Password (SAVE THIS): $DB_PASSWORD"

# Create RDS instance
aws rds create-db-instance \
  --db-instance-identifier school-dismissal-db \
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
  --preferred-backup-window "03:00-04:00" \
  --preferred-maintenance-window "mon:04:00-mon:05:00" \
  --auto-minor-version-upgrade \
  --publicly-accessible false \
  --storage-encrypted \
  --tags Key=Name,Value=school-dismissal-db Key=Environment,Value=production

echo "Creating RDS instance... This will take 5-10 minutes."
echo "Monitor with: aws rds describe-db-instances --db-instance-identifier school-dismissal-db --query 'DBInstances[0].DBInstanceStatus'"
```

### Step 1.4: Wait for RDS to be Available

```bash
# Wait for database to be ready
aws rds wait db-instance-available --db-instance-identifier school-dismissal-db

# Get the database endpoint
DB_ENDPOINT=$(aws rds describe-db-instances \
  --db-instance-identifier school-dismissal-db \
  --query 'DBInstances[0].Endpoint.Address' \
  --output text)

echo "Database Endpoint: $DB_ENDPOINT"

# Construct DATABASE_URL (save this for later)
DATABASE_URL="postgres://school_admin:$DB_PASSWORD@$DB_ENDPOINT:5432/postgres"
echo "DATABASE_URL: $DATABASE_URL"
```

---

## Part 2: EKS Cluster Setup

### Step 2.1: Create EKS Cluster

```bash
# Create EKS cluster (takes 15-20 minutes)
eksctl create cluster \
  --name school-dismissal-cluster \
  --region us-east-1 \
  --nodegroup-name standard-workers \
  --node-type t3.medium \
  --nodes 2 \
  --nodes-min 1 \
  --nodes-max 4 \
  --managed \
  --vpc-nat-mode Single \
  --tags Environment=production,Application=school-dismissal

echo "Creating EKS cluster... This will take 15-20 minutes."
```

### Step 2.2: Update kubeconfig

```bash
# Configure kubectl to use your new cluster
aws eks update-kubeconfig --region us-east-1 --name school-dismissal-cluster

# Verify connection
kubectl get nodes
```

### Step 2.3: Update RDS Security Group to Allow EKS Access

```bash
# Get EKS node security group
EKS_NODE_SG=$(aws eks describe-cluster \
  --name school-dismissal-cluster \
  --query 'cluster.resourcesVpcConfig.clusterSecurityGroupId' \
  --output text)

echo "EKS Security Group: $EKS_NODE_SG"

# Allow RDS access from EKS nodes
aws ec2 authorize-security-group-ingress \
  --group-id $RDS_SG_ID \
  --protocol tcp \
  --port 5432 \
  --source-group $EKS_NODE_SG
```

---

## Part 3: AWS Load Balancer Controller Setup

### Step 3.1: Create IAM Policy

```bash
# Download IAM policy
curl -o iam_policy.json https://raw.githubusercontent.com/kubernetes-sigs/aws-load-balancer-controller/v2.7.0/docs/install/iam_policy.json

# Create IAM policy
aws iam create-policy \
  --policy-name AWSLoadBalancerControllerIAMPolicy \
  --policy-document file://iam_policy.json

# Get your AWS account ID
AWS_ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
echo "AWS Account ID: $AWS_ACCOUNT_ID"
```

### Step 3.2: Create Service Account

```bash
# Create IAM service account for ALB controller
eksctl create iamserviceaccount \
  --cluster=school-dismissal-cluster \
  --namespace=kube-system \
  --name=aws-load-balancer-controller \
  --attach-policy-arn=arn:aws:iam::$AWS_ACCOUNT_ID:policy/AWSLoadBalancerControllerIAMPolicy \
  --override-existing-serviceaccounts \
  --approve
```

### Step 3.3: Install ALB Controller

```bash
# Add EKS Helm repository
helm repo add eks https://aws.github.io/eks-charts
helm repo update

# Install AWS Load Balancer Controller
helm install aws-load-balancer-controller eks/aws-load-balancer-controller \
  -n kube-system \
  --set clusterName=school-dismissal-cluster \
  --set serviceAccount.create=false \
  --set serviceAccount.name=aws-load-balancer-controller

# Verify installation
kubectl get deployment -n kube-system aws-load-balancer-controller
```

---

## Part 4: SSL Certificate Setup

### Step 4.1: Request ACM Certificate

```bash
# Request SSL certificate for your domain
# Replace yourdomain.com with your actual domain
DOMAIN="yourdomain.com"

CERT_ARN=$(aws acm request-certificate \
  --domain-name $DOMAIN \
  --validation-method DNS \
  --tags Key=Name,Value=school-dismissal-cert \
  --query CertificateArn \
  --output text)

echo "Certificate ARN: $CERT_ARN"

# Get validation records
aws acm describe-certificate --certificate-arn $CERT_ARN \
  --query 'Certificate.DomainValidationOptions[0].ResourceRecord' \
  --output table
```

### Step 4.2: Validate Certificate (DNS)

```
IMPORTANT: You must add the DNS validation record to your domain's DNS settings.

If using Route 53:
1. Go to Route 53 in AWS Console
2. Select your hosted zone
3. Create a CNAME record with the Name and Value from above
4. Wait 5-10 minutes for validation

If using another DNS provider (GoDaddy, Namecheap, etc.):
1. Log into your DNS provider
2. Add a CNAME record with the Name and Value from above
3. Wait for DNS propagation (5-30 minutes)
```

Check certificate status:
```bash
aws acm describe-certificate --certificate-arn $CERT_ARN \
  --query 'Certificate.Status' \
  --output text
```

---

## Part 5: Container Image Setup

### Step 5.1: Create ECR Repository

```bash
# Create ECR repository
aws ecr create-repository \
  --repository-name school-dismissal \
  --region us-east-1 \
  --image-scanning-configuration scanOnPush=true \
  --tags Key=Application,Value=school-dismissal

# Get ECR repository URI
ECR_URI=$(aws ecr describe-repositories \
  --repository-names school-dismissal \
  --query 'repositories[0].repositoryUri' \
  --output text)

echo "ECR URI: $ECR_URI"
```

### Step 5.2: Build and Push Docker Image

```bash
# Authenticate Docker to ECR
aws ecr get-login-password --region us-east-1 | docker login --username AWS --password-stdin $ECR_URI

# Build the Docker image
docker build -t school-dismissal:latest .

# Tag the image
docker tag school-dismissal:latest $ECR_URI:latest
docker tag school-dismissal:latest $ECR_URI:v1.0.0

# Push to ECR
docker push $ECR_URI:latest
docker push $ECR_URI:v1.0.0

echo "Image pushed successfully!"
```

---

## Part 6: Kubernetes Configuration

### Step 6.1: Generate Secrets

```bash
# Generate session secret
SESSION_SECRET=$(openssl rand -base64 64)
echo "Session Secret (SAVE THIS): $SESSION_SECRET"

# You'll need:
# - RESEND_API_KEY (from https://resend.com/api-keys)
# - ADMIN_EMAILS (your admin email addresses)
# - Firebase credentials (from https://console.firebase.google.com/)
```

### Step 6.2: Create k8s/secret.yaml

```bash
# Create secret file from template
cp k8s/secret.yaml.template k8s/secret.yaml

# Edit the file with your actual values
# IMPORTANT: This file should NEVER be committed to git
```

Edit `k8s/secret.yaml` with your actual values:

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: school-dismissal-secrets
  namespace: default
type: Opaque
stringData:
  # Use the DATABASE_URL from Part 1
  DATABASE_URL: "postgres://school_admin:YOUR_DB_PASSWORD@YOUR_DB_ENDPOINT:5432/postgres"

  # Use the SESSION_SECRET generated above
  SESSION_SECRET: "YOUR_GENERATED_SESSION_SECRET"

  # Your admin email addresses
  ADMIN_EMAILS: "admin@yourschool.edu"

  # From https://resend.com/api-keys
  RESEND_API_KEY: "re_YOUR_KEY_HERE"

  # From https://console.firebase.google.com/
  VITE_FIREBASE_API_KEY: "YOUR_FIREBASE_API_KEY"
  VITE_FIREBASE_PROJECT_ID: "YOUR_PROJECT_ID"
  VITE_FIREBASE_APP_ID: "YOUR_APP_ID"
```

### Step 6.3: Update ConfigMap

Edit `k8s/configmap.yaml`:

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: school-dismissal-config
  namespace: default
data:
  NODE_ENV: "production"
  PORT: "5001"
  EMAIL_FROM: "School Dismissal <noreply@yourdomain.com>"
  APP_URL: "https://yourdomain.com"  # Replace with your domain
```

### Step 6.4: Update Deployment

Edit `k8s/deployment.yaml` line 20:

```yaml
image: YOUR_ECR_URI:latest  # Replace with your ECR_URI from Part 5
```

Example:
```yaml
image: 123456789012.dkr.ecr.us-east-1.amazonaws.com/school-dismissal:latest
```

### Step 6.5: Update Ingress

Edit `k8s/ingress.yaml`:

Line 12:
```yaml
alb.ingress.kubernetes.io/certificate-arn: YOUR_CERT_ARN  # From Part 4
```

Line 25:
```yaml
- host: yourdomain.com  # Replace with your actual domain
```

---

## Part 7: Deploy to Kubernetes

### Step 7.1: Apply Kubernetes Manifests

```bash
# Apply configurations in order
kubectl apply -f k8s/configmap.yaml
kubectl apply -f k8s/secret.yaml
kubectl apply -f k8s/deployment.yaml
kubectl apply -f k8s/ingress.yaml

# Verify deployment
kubectl get pods -l app=school-dismissal
kubectl get svc school-dismissal-service
kubectl get ingress school-dismissal-ingress
```

### Step 7.2: Wait for Pods to be Ready

```bash
# Watch pod status
kubectl get pods -l app=school-dismissal -w

# Check pod logs
kubectl logs -f deployment/school-dismissal

# If pods are not starting, debug with:
kubectl describe pod <pod-name>
```

### Step 7.3: Run Database Migrations

```bash
# Get a running pod name
POD_NAME=$(kubectl get pods -l app=school-dismissal -o jsonpath='{.items[0].metadata.name}')

# Run database migrations
kubectl exec -it $POD_NAME -- npm run db:push

echo "Database migrations completed!"
```

### Step 7.4: Get Load Balancer URL

```bash
# Get the ALB DNS name
ALB_DNS=$(kubectl get ingress school-dismissal-ingress -o jsonpath='{.status.loadBalancer.ingress[0].hostname}')

echo "Load Balancer DNS: $ALB_DNS"
echo "Your app will be accessible at: https://$ALB_DNS"
```

---

## Part 8: DNS Configuration

### Step 8.1: Create DNS Record

If using Route 53:

```bash
# Get your hosted zone ID
HOSTED_ZONE_ID=$(aws route53 list-hosted-zones-by-name \
  --dns-name $DOMAIN \
  --query "HostedZones[0].Id" \
  --output text | cut -d'/' -f3)

# Create CNAME record
cat > change-batch.json <<EOF
{
  "Changes": [{
    "Action": "CREATE",
    "ResourceRecordSet": {
      "Name": "$DOMAIN",
      "Type": "A",
      "AliasTarget": {
        "HostedZoneId": "Z35SXDOTRQ7X7K",
        "DNSName": "$ALB_DNS",
        "EvaluateTargetHealth": false
      }
    }
  }]
}
EOF

aws route53 change-resource-record-sets \
  --hosted-zone-id $HOSTED_ZONE_ID \
  --change-batch file://change-batch.json

rm change-batch.json
```

If using another DNS provider:
1. Log into your DNS provider (GoDaddy, Namecheap, etc.)
2. Create a CNAME record:
   - Name: @ (or your domain)
   - Value: `$ALB_DNS` (the Load Balancer DNS)
   - TTL: 300

### Step 8.2: Verify Deployment

```bash
# Wait a few minutes for DNS propagation, then test
curl -I https://$DOMAIN

# Or visit in browser:
echo "Visit: https://$DOMAIN"
```

---

## Part 9: Monitoring and Management

### Check Application Health

```bash
# Check pod status
kubectl get pods -l app=school-dismissal

# View logs
kubectl logs -f deployment/school-dismissal

# Check all resources
kubectl get all -l app=school-dismissal

# Check ingress
kubectl describe ingress school-dismissal-ingress
```

### Scale Application

```bash
# Scale to 3 replicas
kubectl scale deployment school-dismissal --replicas=3

# Check scaling
kubectl get pods -l app=school-dismissal
```

### Update Application

```bash
# Build new image
docker build -t school-dismissal:latest .
docker tag school-dismissal:latest $ECR_URI:v1.0.1
docker push $ECR_URI:v1.0.1

# Update deployment
kubectl set image deployment/school-dismissal school-dismissal=$ECR_URI:v1.0.1

# Watch rollout
kubectl rollout status deployment/school-dismissal

# Rollback if needed
kubectl rollout undo deployment/school-dismissal
```

### View Logs

```bash
# Live logs from all pods
kubectl logs -f deployment/school-dismissal --all-containers=true

# Logs from specific pod
kubectl logs <pod-name>

# Previous pod logs (if crashed)
kubectl logs <pod-name> --previous
```

---

## Cost Breakdown (Estimated Monthly)

| Service | Configuration | Estimated Cost |
|---------|--------------|----------------|
| EKS Cluster | Control plane | $73/month |
| EC2 Nodes | 2x t3.medium | ~$60/month |
| RDS PostgreSQL | db.t3.micro, 20GB | ~$15/month |
| Application Load Balancer | - | ~$20/month |
| Data Transfer | Moderate usage | ~$10/month |
| **Total** | | **~$178/month** |

### Cost Optimization Tips

1. **Use Spot Instances for nodes** (save up to 90%):
   ```bash
   eksctl create nodegroup --cluster school-dismissal-cluster --spot --instance-types=t3.medium,t3.small
   ```

2. **Use smaller RDS instance for testing**:
   - db.t3.micro → db.t4g.micro (~$12/month)

3. **Enable RDS Auto-scaling** for storage

4. **Use AWS Savings Plans** for long-term discounts

---

## Troubleshooting

### Pods not starting

```bash
# Check events
kubectl describe pod <pod-name>

# Check logs
kubectl logs <pod-name>

# Common issues:
# - Image pull errors: Check ECR permissions
# - CrashLoopBackOff: Check application logs
# - Secret not found: Verify secret.yaml was applied
```

### Database connection issues

```bash
# Test from pod
kubectl exec -it <pod-name> -- sh
# Inside pod:
nc -zv $DB_ENDPOINT 5432

# Check security groups allow traffic
# Check DATABASE_URL is correct in secret
```

### Load Balancer not created

```bash
# Check ALB controller logs
kubectl logs -n kube-system deployment/aws-load-balancer-controller

# Verify IAM permissions
# Verify certificate ARN is correct
```

### SSL/Certificate issues

```bash
# Check certificate status
aws acm describe-certificate --certificate-arn $CERT_ARN

# Ensure certificate is validated
# Ensure certificate is in the same region as ALB
```

---

## Security Checklist

- [ ] RDS is not publicly accessible
- [ ] Security groups restrict access appropriately
- [ ] SSL/TLS enabled on load balancer
- [ ] Secrets stored in Kubernetes Secrets (not ConfigMap)
- [ ] k8s/secret.yaml is in .gitignore and never committed
- [ ] Database backups enabled (7-day retention)
- [ ] Database encryption at rest enabled
- [ ] Non-root user in Docker container
- [ ] Resource limits set on pods
- [ ] Regular security updates applied

---

## Cleanup (Delete Everything)

If you need to tear down the entire infrastructure:

```bash
# Delete Kubernetes resources
kubectl delete -f k8s/ingress.yaml
kubectl delete -f k8s/deployment.yaml
kubectl delete -f k8s/secret.yaml
kubectl delete -f k8s/configmap.yaml

# Delete EKS cluster (this also deletes the ALB)
eksctl delete cluster --name school-dismissal-cluster --region us-east-1

# Delete RDS instance
aws rds delete-db-instance \
  --db-instance-identifier school-dismissal-db \
  --skip-final-snapshot

# Delete ECR repository
aws ecr delete-repository \
  --repository-name school-dismissal \
  --force

# Delete security groups, subnet groups, etc.
# (AWS Console or CLI commands)
```

---

## Next Steps

1. Set up monitoring with CloudWatch or Prometheus
2. Configure automated backups
3. Set up CI/CD pipeline with GitHub Actions
4. Configure auto-scaling based on metrics
5. Set up alerts for application errors
6. Configure log aggregation (CloudWatch Logs or ELK)

## Support

For issues or questions:
- Check kubectl logs: `kubectl logs -f deployment/school-dismissal`
- Check AWS CloudWatch Logs
- Review Kubernetes events: `kubectl get events --sort-by='.lastTimestamp'`
