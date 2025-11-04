# Kubernetes Deployment Files

This directory contains all the Kubernetes manifests needed to deploy the School Dismissal Management System to AWS EKS.

## Files

- **configmap.yaml** - Non-sensitive configuration (environment, port, email settings)
- **secret.yaml.template** - Template for sensitive data (copy to secret.yaml and fill in values)
- **deployment.yaml** - Main application deployment with service definition
- **ingress.yaml** - AWS ALB Ingress configuration for external access

## Quick Setup

1. Copy the secret template and fill in your values:
   ```bash
   cp secret.yaml.template secret.yaml
   # Edit secret.yaml with your actual values
   ```

2. Generate a secure session secret:
   ```bash
   openssl rand -base64 64
   ```

3. Update configmap.yaml with your domain and settings

4. Update ingress.yaml with:
   - Your domain name
   - Your ACM certificate ARN

5. Update deployment.yaml with:
   - Your ECR registry URL

6. Apply the manifests:
   ```bash
   kubectl apply -f configmap.yaml
   kubectl apply -f secret.yaml
   kubectl apply -f deployment.yaml
   kubectl apply -f ingress.yaml
   ```

## Environment Variables

### ConfigMap (non-sensitive)
- `NODE_ENV` - Application environment (production)
- `PORT` - Port the app listens on (5001)
- `EMAIL_FROM` - Sender email address
- `APP_URL` - Public URL of your application

### Secret (sensitive)
- `DATABASE_URL` - PostgreSQL connection string
- `SESSION_SECRET` - Secret for session encryption
- `ADMIN_EMAILS` - Comma-separated list of admin emails
- `RESEND_API_KEY` - API key for Resend email service
- `VITE_FIREBASE_API_KEY` - Firebase API key
- `VITE_FIREBASE_PROJECT_ID` - Firebase project ID
- `VITE_FIREBASE_APP_ID` - Firebase app ID

## Important Notes

- **NEVER commit secret.yaml to git** - It's already in .gitignore
- Always use the template file as a reference
- Update resource limits in deployment.yaml based on your needs
- The deployment uses 2 replicas by default for high availability
- Health checks are configured for both liveness and readiness probes

## Useful Commands

Check deployment status:
```bash
kubectl get pods -l app=school-dismissal
kubectl get svc school-dismissal-service
kubectl get ingress school-dismissal-ingress
```

View logs:
```bash
kubectl logs -f deployment/school-dismissal
```

Update configuration:
```bash
# After editing configmap.yaml
kubectl apply -f configmap.yaml
kubectl rollout restart deployment/school-dismissal

# After editing secret.yaml
kubectl apply -f secret.yaml
kubectl rollout restart deployment/school-dismissal
```

Scale the application:
```bash
kubectl scale deployment school-dismissal --replicas=3
```

For more detailed instructions, see [DEPLOYMENT.md](../DEPLOYMENT.md) in the root directory.
