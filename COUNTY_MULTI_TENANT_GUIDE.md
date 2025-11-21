# County Multi-Tenant Setup Guide

## Overview

The app now supports **multiple counties with separate URLs and branding**. Each county can have:
- Custom domain (e.g., `school.lakecounty.gov`)
- Custom logo
- Custom colors (primary, secondary, accent)
- Custom app name
- Custom support contact info

## How It Works

### 1. Architecture

```
Single App Deployment (school-dismissal on Cloud Run)
    ↓
Multiple Domain Mappings
    ├── dismissify.com (default)
    ├── school.lakecounty.gov (Lake County)
    ├── dismissal.orangecounty.gov (Orange County)
    └── school.anycounty.gov (Any County)
```

### 2. Branding Configuration

All branding is configured in: `client/src/config/branding.ts`

**Example:**
```typescript
'school.lakecounty.gov': {
  appName: 'Lake County Schools',
  logoUrl: '/branding/lakecounty-logo.png',
  colors: {
    primary: '#1e40af',    // Dark Blue
    secondary: '#059669',  // Emerald
    accent: '#dc2626',     // Red
  },
  support: {
    email: 'schooldismissal@lakecounty.gov',
    phone: '(555) 123-4567',
  },
  footer: {
    organizationName: 'Lake County Public Schools',
    copyrightText: '© 2025 Lake County Public Schools.',
  },
}
```

### 3. Adding a New County

**Step 1: Add branding configuration**

Edit `client/src/config/branding.ts`:

```typescript
'school.yourcounty.gov': {
  appName: 'Your County Schools',
  logoUrl: '/branding/yourcounty-logo.png',
  colors: {
    primary: '#your-color',
    secondary: '#your-color',
    accent: '#your-color',
  },
  support: {
    email: 'support@yourcounty.gov',
  },
  footer: {
    organizationName: 'Your County Schools',
  },
}
```

**Step 2: Add logo file**

Upload logo to: `client/public/branding/yourcounty-logo.png`

**Step 3: Deploy**

```bash
npm run build
gcloud builds submit --region=us-central1
gcloud run deploy school-dismissal \
  --image=us-central1-docker.pkg.dev/school-dismissal-1762519982/school-dismissal-repo/school-dismissal:latest \
  --region=us-central1 \
  [... other flags ...]
```

**Step 4: Set up domain mapping**

```bash
gcloud beta run domain-mappings create school.yourcounty.gov \
  --service=school-dismissal \
  --region=us-central1
```

**Step 5: Configure DNS**

Add the DNS records shown by the domain mapping command to your county's DNS.

## Using Branding in Components

### Example 1: Show app name in header

```typescript
import { useBranding } from '@/hooks/useBranding';

function Header() {
  const branding = useBranding();

  return (
    <header>
      <h1>{branding.appName}</h1>
      {branding.logoUrl && <img src={branding.logoUrl} alt="Logo" />}
    </header>
  );
}
```

### Example 2: Show support contact

```typescript
import { useBranding } from '@/hooks/useBranding';

function Footer() {
  const branding = useBranding();

  return (
    <footer>
      <p>{branding.footer?.copyrightText}</p>
      <p>Support: {branding.support.email}</p>
      {branding.support.phone && <p>Phone: {branding.support.phone}</p>}
    </footer>
  );
}
```

### Example 3: Use custom colors

Colors are automatically applied as CSS variables:
- `--color-primary`
- `--color-secondary`
- `--color-accent`

They're available in your Tailwind classes automatically!

## Data Isolation

Schools are already filtered by organization. Each county should:

1. Create their schools in the admin portal
2. Assign teachers to those schools
3. Parents register for their specific school

The app already handles multi-tenant data separation!

## Cost Considerations

**Option 1: Single Deployment (Current)**
- Cost: ~$30-50/month
- All counties share resources
- Easy to maintain

**Option 2: Separate Deployments**
- Cost: ~$30-50/month **per county**
- Complete isolation
- Harder to maintain

**Recommendation:** Start with single deployment (current setup). Scale to separate deployments only if needed.

## DNS Setup Example

When you run domain mapping, Google Cloud will give you DNS records like:

```
NAME                        TYPE    DATA
school.yourcounty.gov       CNAME   ghs.googlehosted.com
www.school.yourcounty.gov   CNAME   ghs.googlehosted.com
```

Add these to your county's DNS provider.

## Testing

1. **Local testing:**
   - Edit `/etc/hosts`: `127.0.0.1 school.test.local`
   - Access: `http://school.test.local:5001`

2. **Production testing:**
   - Access your domain: `https://school.yourcounty.gov`
   - Verify branding loads correctly
   - Check colors, logo, app name

## Security Notes

- Each county sees only their schools' data
- Authentication is separate per school
- Admins are org-scoped
- No cross-county data access

## Support

For questions about multi-tenant setup, contact: support@dismissify.com
