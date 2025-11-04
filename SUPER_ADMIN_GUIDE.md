# Super Admin & School Customization Guide

## Overview

This application now supports **Super Admin** functionality, allowing designated administrators to customize the school's settings and manage other administrators.

## Features

### 1. Super Admin Role
- **Regular Admins**: Can view analytics, manage announcements, and monitor dismissals
- **Super Admins**: Have all regular admin permissions PLUS:
  - Customize school branding and settings
  - Promote/demote other administrators
  - Manage school-wide configuration

### 2. School Customization
Super admins can customize:
- **School Name**: Display name for your institution
- **School Logo**: URL to your school's logo image
- **Color Scheme**: Primary, secondary, and accent colors
- **Contact Information**: Email, phone, and physical address
- **Timezone**: Set the correct timezone for your location
- **Dismissal Settings**: Configure dismissal times and rules
- **Feature Toggles**: Enable/disable geofencing and SMS notifications

### 3. Admin Management
Super admins can:
- View all administrators in the system
- Promote regular admins to super admin
- Demote super admins to regular admin (cannot demote yourself)

## How to Promote Your First Super Admin

### Option 1: Via Database (Recommended)

1. Connect to your PostgreSQL database:
```bash
psql -U postgres -d school_dismissal
```

2. Update an existing admin to super admin:
```sql
UPDATE admins
SET is_super_admin = true
WHERE email = 'your-admin@school.edu';
```

3. Verify the change:
```sql
SELECT id, email, name, is_super_admin FROM admins;
```

### Option 2: Via Node Script

Create a script `scripts/promote-admin.ts`:
```typescript
import pg from 'pg';
import { config } from '../server/config';

const { Pool } = pg;

async function promoteAdmin(email: string) {
  const pool = new Pool({ connectionString: config.databaseUrl });

  try {
    const result = await pool.query(
      'UPDATE admins SET is_super_admin = true WHERE email = $1 RETURNING *',
      [email]
    );

    if (result.rows.length === 0) {
      console.error(`❌ No admin found with email: ${email}`);
    } else {
      console.log(`✅ Successfully promoted ${result.rows[0].name} to super admin`);
    }
  } finally {
    await pool.end();
  }
}

const email = process.argv[2];
if (!email) {
  console.error('Usage: npx tsx scripts/promote-admin.ts <admin-email>');
  process.exit(1);
}

promoteAdmin(email);
```

Run it:
```bash
npx tsx scripts/promote-admin.ts admin@school.edu
```

## Using the School Customization Interface

1. **Login as Super Admin**
   - Go to `/admin-login`
   - Enter your super admin email and name

2. **Navigate to Settings Tab**
   - Click on the "Settings" tab in the admin dashboard
   - You'll see two sections:
     - **School Customization**: Branding and settings
     - **Admin Management**: Promote/demote admins

3. **Customize School Settings**
   - Edit any field (school name, colors, contact info)
   - Use the color pickers for easy color selection
   - Click "Save Changes" to apply
   - Changes are saved immediately to the database

4. **Manage Administrators**
   - View all admins in the system
   - Click "Promote to Super Admin" to give admin super admin access
   - Click "Demote" to revoke super admin status
   - You cannot demote yourself (safety feature)

## Regular Admin Experience

Regular admins can:
- View the Settings tab
- See all school customization settings (read-only)
- **Cannot** modify any settings (fields are disabled)
- **Cannot** see the Admin Management section
- A warning badge shows "(Super Admin Only - View Mode)"

## API Endpoints

### School Customization
- `GET /api/school-customization` - Get current customization (any admin)
- `PATCH /api/school-customization` - Update customization (super admin only)

### Admin Management
- `GET /api/admins` - List all admins (super admin only)
- `PATCH /api/admins/:id/promote` - Promote to super admin (super admin only)
- `PATCH /api/admins/:id/demote` - Demote from super admin (super admin only)
- `GET /api/admin/me` - Get current admin info (any admin)

## Database Schema Changes

### Admins Table
Added column:
- `is_super_admin` (boolean, default: false)

### New Table: school_customizations
```sql
- id (uuid, primary key)
- school_name (text)
- school_logo (text, URL)
- primary_color (text, hex color)
- secondary_color (text, hex color)
- accent_color (text, hex color)
- timezone (text)
- contact_email (text)
- contact_phone (text)
- address (text)
- dismissal_start_time (text, HH:mm format)
- dismissal_end_time (text, HH:mm format)
- max_wait_time_minutes (real)
- enable_geofencing (boolean)
- enable_sms_notifications (boolean)
- updated_by (varchar, admin ID)
- updated_at (timestamp)
- created_at (timestamp)
```

## Security Considerations

1. **Super Admin Middleware**: All sensitive endpoints are protected with `requireSuperAdminAuth()`
2. **Self-Protection**: Admins cannot demote themselves
3. **Session-Based Auth**: Uses HttpOnly cookies for secure authentication
4. **Database-Level Defaults**: New admins are regular admins by default
5. **Frontend Validation**: Forms are disabled for non-super admins

## Troubleshooting

### Issue: "Super admin access required" error
**Solution**: Make sure your admin account has `is_super_admin = true` in the database

### Issue: Settings tab shows placeholder content
**Solution**: Ensure the database migration ran successfully:
```bash
npx tsx scripts/run-migration.ts
```

### Issue: Color picker not working
**Solution**: Make sure you're using a modern browser (Chrome, Firefox, Safari, Edge)

### Issue: Cannot see Admin Management section
**Solution**: Only super admins can see this section. Regular admins won't see it at all.

## Migration

The migration script `migrations/0001_add_super_admin_and_customization.sql` adds:
- `is_super_admin` column to `admins` table
- `school_customizations` table
- Default school customization entry

Run it with:
```bash
npx tsx scripts/run-migration.ts
```

Or apply manually:
```bash
psql -U postgres -d school_dismissal < migrations/0001_add_super_admin_and_customization.sql
```

## Future Enhancements

Potential features to add:
- Logo upload functionality (currently URL-based)
- More granular permissions (e.g., can manage settings but not promote admins)
- Audit log for admin actions
- Email notifications when promoted/demoted
- Multi-school support with school selection
- Theme preview before saving
- Import/export configuration

## Support

For issues or questions, please check:
1. Database connection is working
2. Migration ran successfully
3. At least one admin is promoted to super admin
4. Browser console for any JavaScript errors
