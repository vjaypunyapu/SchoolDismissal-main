# Multi-School System Implementation Guide

## Overview

The School Dismissal Management System now supports **multi-school management** with a hierarchical admin system:

- **County Super Admin**: Manages multiple schools across a county
- **School Super Admin**: Manages a specific school
- **Regular Admin**: View-only access for their school

## System Architecture

### Three-Tier Admin Hierarchy

1. **County Super Admin**
   - Can create and manage multiple schools
   - Can create admins and teachers for any school
   - Can create other county super admins
   - Has access to all data across all schools
   - `isCountySuperAdmin = true`, `schoolId = null`

2. **School Super Admin**
   - Assigned to a specific school
   - Can create regular admins for their school only
   - Can create teachers for their school only
   - Can only view/manage data for their school
   - `isSuperAdmin = true`, `schoolId = <school-id>`

3. **Regular Admin**
   - Assigned to a specific school
   - View-only access to school data
   - Cannot create admins or teachers
   - `isSuperAdmin = false`, `schoolId = <school-id>`

## Database Changes

### New Tables

**schools table:**
```sql
- id (varchar, primary key)
- name (text, required)
- address (text)
- city (text)
- state (text)
- zip_code (text)
- phone_number (text)
- email (text)
- is_active (boolean, default true)
- created_at (timestamp)
- updated_at (timestamp)
```

### Modified Tables

**admins table:**
- Added `school_id` (varchar, nullable) - null for county super admins
- Added `is_county_super_admin` (boolean, default false)

**teachers table:**
- Added `school_id` (varchar, required) - all teachers must belong to a school

## Migration

The migration [0002_add_multi_school_support.sql](migrations/0002_add_multi_school_support.sql) was already run successfully. It:

1. Created the `schools` table
2. Added `school_id` and `is_county_super_admin` columns to `admins`
3. Added `school_id` column to `teachers`
4. Created a default school: `'default-school-id'` named "Default School"
5. Assigned all existing teachers and admins to the default school

## API Endpoints

### School Management (County Super Admin Only)

```
GET    /api/schools              - Get all schools
GET    /api/schools/:id          - Get single school
POST   /api/schools              - Create new school
PATCH  /api/schools/:id          - Update school
DELETE /api/schools/:id          - Deactivate school (soft delete)
GET    /api/schools/:id/admins   - Get admins for a school
GET    /api/schools/:id/teachers - Get teachers for a school
```

### Admin Management

```
GET    /api/admins               - Get admins (filtered by school for school admins)
POST   /api/admins               - Create admin with school assignment
GET    /api/admin/me             - Get current admin info (includes schoolId and isCountySuperAdmin)
PATCH  /api/admins/:id/promote   - Promote to super admin
PATCH  /api/admins/:id/demote    - Demote from super admin
```

**POST /api/admins behavior:**
- County Super Admin:
  - Can create county super admins (schoolId must be null/omitted)
  - Can create school super admins (schoolId required)
  - Can create regular admins (schoolId required)
- School Super Admin:
  - Cannot create county super admins or other school super admins
  - Can only create regular admins for their own school
  - schoolId automatically set to their school

### Teacher Management

```
GET    /api/teachers             - Get teachers (filtered by school for school admins)
POST   /api/teachers             - Create teacher with school assignment
```

**POST /api/teachers behavior:**
- County Super Admin: Must specify schoolId
- School Super Admin: schoolId automatically set to their school

## UI Components

### School Management Card (Settings Tab)

Only visible to **County Super Admins**. Features:

- View all schools in a table
- Create new schools with full address details
- Edit existing schools
- Deactivate schools (soft delete)
- Shows school status (Active/Inactive)

**Form Fields:**
- School Name (required)
- Address
- City, State, Zip Code
- Phone Number
- Email

### Admin Management Card (Settings Tab)

Enhanced to support school assignment:

**For County Super Admins:**
- School dropdown selector (required for school-level admins)
- "Make County Super Admin" checkbox
- "Make School Super Admin" checkbox
- When creating county super admin, school selector is hidden

**For School Super Admins:**
- Can only create regular admins
- No school selector (automatically uses their school)
- "Make School Super Admin" checkbox is disabled

**For Regular Admins:**
- Admin Management card is not visible

### Teacher Management Card (Settings Tab)

Enhanced to support school assignment:

**For County Super Admins:**
- School dropdown selector (required)

**For School Super Admins:**
- No school selector (automatically uses their school)

## Permissions Matrix

| Action | County Super Admin | School Super Admin | Regular Admin |
|--------|-------------------|-------------------|---------------|
| View all schools | ✅ | ❌ | ❌ |
| Create/Edit schools | ✅ | ❌ | ❌ |
| View all admins (all schools) | ✅ | ❌ | ❌ |
| View admins (own school) | ✅ | ✅ | ❌ |
| Create county super admin | ✅ | ❌ | ❌ |
| Create school super admin | ✅ | ❌ | ❌ |
| Create regular admin (any school) | ✅ | ❌ | ❌ |
| Create regular admin (own school) | ✅ | ✅ | ❌ |
| View all teachers (all schools) | ✅ | ❌ | ❌ |
| View teachers (own school) | ✅ | ✅ | ✅ |
| Create teacher (any school) | ✅ | ❌ | ❌ |
| Create teacher (own school) | ✅ | ✅ | ❌ |
| View school customization | ✅ | ✅ | ✅ |
| Edit school customization | ✅ | ✅ | ❌ |

## Getting Started

### 1. Promote First County Super Admin

Use the script to promote an existing admin to county super admin:

```bash
# Create a script to promote to county super admin
npx tsx scripts/promote-county-admin.ts admin1@school.edu
```

Or manually update the database:
```sql
UPDATE admins
SET is_county_super_admin = true, school_id = NULL
WHERE email = 'your-email@school.edu';
```

### 2. Login as County Super Admin

Navigate to [http://localhost:5001/admin-login](http://localhost:5001/admin-login) and login with your county super admin credentials.

### 3. Create Schools

1. Go to the **Settings** tab
2. You'll see the **School Management** card at the top
3. Click **"Add School"**
4. Fill in school details:
   - School Name (required)
   - Address, City, State, Zip Code
   - Phone Number
   - Email
5. Click **"Create School"**

### 4. Create School Super Admins

1. In the **Admin Management** card
2. Click **"Add Admin"**
3. Fill in:
   - Full Name
   - Email
   - **Select School** from dropdown
   - Check **"Make School Super Admin"**
4. Click **"Create Admin"**

### 5. School Super Admins Create Their Staff

School super admins can now:
1. Login at [http://localhost:5001/admin-login](http://localhost:5001/admin-login)
2. Go to Settings tab
3. Create regular admins for their school
4. Create teachers for their school

## Example Workflow

### County Setup

**Day 1: County Admin Creates Schools**
```
1. Login as county super admin
2. Go to Settings → School Management
3. Create schools:
   - Lincoln Elementary School
   - Washington Middle School
   - Jefferson High School
```

**Day 1: Assign School Super Admins**
```
1. Go to Settings → Admin Management
2. Create school super admins:
   - principal-lincoln@county.edu → Lincoln Elementary
   - principal-washington@county.edu → Washington Middle School
   - principal-jefferson@county.edu → Jefferson High School
```

### School Setup

**Day 2: School Principals Add Their Staff**

Lincoln Elementary Principal:
```
1. Login as principal-lincoln@county.edu
2. Go to Settings → Admin Management
3. Add regular admins:
   - vp-lincoln@county.edu (Vice Principal)
   - secretary-lincoln@county.edu (School Secretary)
4. Go to Settings → Teacher Management
5. Add teachers:
   - teacher1@lincoln.edu (Grade 1)
   - teacher2@lincoln.edu (Grade 2)
   - etc.
```

## Data Isolation

- **County Super Admins** see all data from all schools
- **School-level admins and teachers** only see data from their assigned school
- API routes automatically filter data based on the current user's `schoolId`

## Security Features

1. **Role-based access control**: Middleware enforces permissions at API level
2. **School isolation**: School-level users cannot access other schools' data
3. **Automatic school assignment**: School super admins can't assign to wrong school
4. **Validation**: Backend validates school exists before assignment
5. **Prevent orphaned schools**: Cannot delete school with assigned users

## Common Operations

### Change Admin's School

County super admin can reassign admins to different schools (not implemented in UI, but backend supports it):

```typescript
// API call
PATCH /api/admins/:id
Body: { schoolId: 'new-school-id' }
```

### Deactivate a School

1. Ensure no admins or teachers are assigned to the school
2. Go to School Management
3. Click the power button (deactivate)
4. School will be marked inactive but not deleted

### View School Statistics

County super admin can view which admins/teachers belong to each school:

```
GET /api/schools/:id/admins
GET /api/schools/:id/teachers
```

## Troubleshooting

### Issue: School dropdown not showing
**Solution**: Make sure you're logged in as county super admin. Check:
```sql
SELECT email, is_county_super_admin FROM admins WHERE email = 'your-email';
```

### Issue: Cannot create admin - "School ID required"
**Solution**:
- County super admin: Make sure to select a school (unless creating county super admin)
- School super admin: This should auto-assign; check that your schoolId is set

### Issue: Cannot see other schools' data
**Solution**: This is correct! School-level admins should only see their school's data. Only county super admins see all schools.

## Next Steps

Consider implementing:

1. **Bulk Import**: CSV import for multiple schools/teachers
2. **School Transfer**: UI for changing admin/teacher school assignments
3. **School Analytics**: Per-school statistics and reporting
4. **Email Notifications**: Welcome emails when accounts are created
5. **Audit Logs**: Track which county admin created which schools/users
6. **School Branding**: Per-school customization (extend school_customization table with schoolId)

## Summary

You now have a complete multi-school management system with:

- ✅ Hierarchical admin structure (County → School → Regular)
- ✅ School CRUD operations
- ✅ School-based admin/teacher assignment
- ✅ Automatic data filtering by school
- ✅ Complete UI for managing schools, admins, and teachers
- ✅ Role-based permissions
- ✅ Data isolation between schools

All backend routes and frontend components are fully integrated and working!
