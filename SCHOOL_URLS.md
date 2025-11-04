# School-Specific URLs

Each school now has its own unique URL for accessing the dismissal system.

## How It Works

When you create a school, the system automatically generates a URL-friendly "slug" from the school name.

### Examples

| School Name | Generated Slug | School URL |
|------------|----------------|------------|
| Floris Elementary School | `floris-elementary-school` | `yourdomain.com/school/floris-elementary-school` |
| Lincoln High School | `lincoln-high-school` | `yourdomain.com/school/lincoln-high-school` |
| St. Mary's Academy | `st-marys-academy` | `yourdomain.com/school/st-marys-academy` |

## Available Routes

For each school, the following routes are available:

### Parent Routes
- **Login Page**: `/school/:slug`
- **Parent Dashboard**: `/school/:slug/parent/:parentId`

### Teacher Routes
- **Login Page**: `/school/:slug/teacher-login`
- **Teacher Dashboard**: `/school/:slug/teacher/:teacherId`

### Admin Routes
- **Login Page**: `/school/:slug/admin-login`
- **Admin Dashboard**: `/school/:slug/admin/:adminId`

## Using School URLs

### For Parents
Share the school-specific login URL with parents:
```
http://yourdomain.com/school/floris-elementary-school
```

### For Teachers
Teachers can access their login page at:
```
http://yourdomain.com/school/floris-elementary-school/teacher-login
```

### For Admins
School admins can login at:
```
http://yourdomain.com/school/floris-elementary-school/admin-login
```

## Benefits

1. **Branded Experience**: Each school gets its own dedicated URL
2. **Easy Sharing**: Simple, memorable URLs for each school
3. **Multi-School Support**: Perfect for district-level deployments
4. **SEO Friendly**: Clean, readable URLs

## Finding Your School's URL

### As a County Super Admin
1. Log in to the admin dashboard
2. Go to School Management
3. View the list of schools - each shows its slug
4. Construct the URL: `yourdomain.com/school/[slug]`

### As a School Admin
Your school's slug is visible in your school settings.

## Custom Domain Setup (Optional)

For production deployments, you can set up custom domains for each school:

### Subdomain Approach
- `floris.schooldistrict.com`
- `lincoln.schooldistrict.com`

This requires:
1. DNS wildcard record configuration
2. SSL certificate for wildcard subdomain
3. Additional server configuration

**Note**: The current implementation uses path-based routing (`/school/:slug`), which is easier to set up and maintain.

## API Endpoint

To get school information by slug:

```
GET /api/schools/slug/:slug
```

Example:
```bash
curl http://localhost:5001/api/schools/slug/floris-elementary-school
```

Response:
```json
{
  "id": "75feb99d-f418-4f30-93f0-eedfcdd9c286",
  "name": "Floris Elementary School",
  "slug": "floris-elementary-school",
  "address": "123 Main St",
  "city": "Springfield",
  "state": "VA",
  "zipCode": "22033",
  "phoneNumber": "(555) 123-4567",
  "email": "info@floris.edu",
  "isActive": true
}
```

## Database Schema

Each school has a `slug` field in the database:

```sql
ALTER TABLE schools ADD COLUMN slug TEXT NOT NULL UNIQUE;
```

The slug is:
- Automatically generated from school name
- Lowercase letters and numbers only
- Spaces replaced with hyphens
- Special characters removed
- Unique across all schools

## Migration

If you have existing schools, run the migration:

```bash
npx tsx scripts/run-migration-slug.ts
```

This will:
1. Add the `slug` column to existing schools table
2. Generate slugs for all existing schools
3. Display the generated URLs
