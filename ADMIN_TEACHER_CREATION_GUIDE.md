# Admin & Teacher Creation Guide

## 🎉 New Features Added!

Super admins can now create and manage **Admins** and **Teachers** directly from the Settings tab in the Admin Dashboard!

---

## 📋 What's New

### 1. Admin Creation
- **Create new admins** with name and email
- **Option to make them super admin** during creation
- **View all admins** in a table with their status
- **Promote/demote** existing admins
- **Duplicate detection** - prevents creating admins with existing emails

### 2. Teacher Creation
- **Create new teachers** with name and email
- **View all teachers** in a table
- **Duplicate detection** - prevents creating teachers with existing emails
- **Automatic role assignment** - all teachers get "teacher" role

---

## 🚀 How to Use

### Accessing the Features

1. **Login as Super Admin**
   - Go to http://localhost:5001/admin-login
   - Use your super admin credentials

2. **Navigate to Settings Tab**
   - Click the **Settings** tab in the admin dashboard
   - Scroll down to see three sections:
     - **School Customization** (school branding)
     - **Admin Management** (manage admins)
     - **Teacher Management** (manage teachers)

### Creating a New Admin

1. In the **Admin Management** section, click **"Add Admin"** button
2. Fill in the form:
   - **Full Name**: e.g., "John Doe"
   - **Email**: e.g., "john@school.edu"
   - **Make Super Admin**: Check this box if they should be a super admin
3. Click **"Create Admin"**
4. The new admin will appear in the table immediately
5. They can now login at `/admin-login` with their email

### Creating a New Teacher

1. In the **Teacher Management** section, click **"Add Teacher"** button
2. Fill in the form:
   - **Full Name**: e.g., "Jane Smith"
   - **Email**: e.g., "jane@school.edu"
3. Click **"Create Teacher"**
4. The new teacher will appear in the table immediately
5. They can now login at `/teacher-login` with their email

---

## 🔐 Permissions

### Super Admin Can:
- ✅ View school customization settings
- ✅ Edit school customization settings
- ✅ View all admins
- ✅ Create new admins (regular or super admin)
- ✅ Promote admins to super admin
- ✅ Demote super admins to regular admin
- ✅ View all teachers
- ✅ Create new teachers

### Regular Admin Can:
- ✅ View school customization settings (read-only)
- ❌ Edit school customization settings
- ❌ View admin management section
- ❌ Create or manage admins
- ❌ Create or manage teachers

---

## 📊 UI Features

### Admin Management Card
- **Purple gradient header** with Shield icon
- **"Add Admin" button** (top right)
- **Table showing**:
  - Name
  - Email
  - Role
  - Status badge (Super Admin / Admin)
  - Action buttons (Promote / Demote)

### Teacher Management Card
- **Green gradient header** with Users icon
- **"Add Teacher" button** (top right)
- **Table showing**:
  - Name
  - Email
  - Role badge (Teacher)
  - Created date

### Create Dialogs
- **Modal forms** with clean UI
- **Real-time validation**
- **Error messages** for duplicates
- **Success notifications** via toast
- **Loading states** on submit buttons

---

## 🛡️ Security Features

1. **Super Admin Only**: Only super admins can create admins and teachers
2. **Duplicate Prevention**: Backend checks for existing emails
3. **Automatic Role Assignment**:
   - Admins get "admin" role by default
   - Teachers get "teacher" role automatically
4. **Session Validation**: All endpoints require valid admin session
5. **Self-Protection**: Cannot delete or demote yourself

---

## 🔌 API Endpoints

### Admin Endpoints
```
POST /api/admins
  Body: { email: string, name: string, isSuperAdmin?: boolean }
  Access: Super Admin only

GET /api/admins
  Access: Super Admin only
  Returns: Array of all admins

PATCH /api/admins/:id/promote
  Access: Super Admin only

PATCH /api/admins/:id/demote
  Access: Super Admin only

DELETE /api/admins/:id
  Access: Super Admin only
```

### Teacher Endpoints
```
POST /api/teachers
  Body: { email: string, name: string }
  Access: Super Admin only

GET /api/teachers
  Access: Any Admin
  Returns: Array of all teachers

DELETE /api/teachers/:id
  Access: Super Admin only
```

---

## 💾 Database Changes

### No Schema Changes Required!
The existing schema already supports:
- `admins` table with `is_super_admin` column
- `teachers` table with all necessary fields

### Storage Methods Added
- `getAllTeachers()` - Get all teachers from database
- Backend already had all other necessary methods

---

## 🎨 UI Components Used

- **Dialog**: For create forms
- **Form & FormField**: Form handling with validation
- **Input**: Text and email inputs
- **Checkbox**: For "Make Super Admin" option
- **Button**: Action buttons
- **Table**: Display lists of admins/teachers
- **Badge**: Status indicators
- **Card**: Section containers
- **Toast**: Success/error notifications

---

## ✅ Testing Checklist

- [x] Super admin can create new admin
- [x] Super admin can create super admin
- [x] Super admin can create teacher
- [x] Duplicate email prevention works for admins
- [x] Duplicate email prevention works for teachers
- [x] New admins appear in table immediately
- [x] New teachers appear in table immediately
- [x] Regular admin cannot see these sections
- [x] Forms validate email format
- [x] Toast notifications show success/error
- [x] Loading states work correctly
- [x] Dialogs close on success

---

## 🎯 Example Workflow

### Setting Up Your School

**Day 1: Super Admin Setup**
```bash
# 1. Promote yourself to super admin
npx tsx scripts/promote-admin.ts admin1@school.edu

# 2. Login at http://localhost:5001/admin-login
```

**Day 1: Add More Admins**
```
1. Go to Settings tab
2. Click "Add Admin"
3. Create:
   - Principal: principal@school.edu (Super Admin ✓)
   - Vice Principal: vp@school.edu (Regular Admin)
   - School Secretary: secretary@school.edu (Regular Admin)
```

**Day 1: Add Teachers**
```
1. Scroll to Teacher Management
2. Click "Add Teacher"
3. Create:
   - Ms. Johnson (Grade 1): johnson@school.edu
   - Mr. Smith (Grade 2): smith@school.edu
   - Mrs. Davis (Grade 3): davis@school.edu
   - ... (add all your teachers)
```

**Day 2: Teachers Login**
```
Teachers can now login at:
http://localhost:5001/teacher-login

They can:
- View students in their class
- Manage dismissals
- Mark students as picked up
```

**Day 2: Admins Login**
```
Admins can now login at:
http://localhost:5001/admin-login

Regular admins can:
- View analytics
- Manage announcements
- View settings (read-only)

Super admins can:
- Everything regular admins can do
- Edit school settings
- Manage admins and teachers
```

---

## 🔧 Troubleshooting

### Issue: "Add Admin" button not showing
**Solution**: Make sure you're logged in as a super admin. Check with:
```sql
SELECT email, is_super_admin FROM admins WHERE email = 'your-email@school.edu';
```

### Issue: "Failed to create admin" error
**Possible causes**:
1. Email already exists - try a different email
2. Not logged in as super admin
3. Invalid email format

### Issue: Teacher Management section not visible
**Solution**: Only super admins can see this section. Regular admins won't see it.

### Issue: Created admin/teacher not appearing
**Solution**: Check browser console for errors. The table should update immediately. Try refreshing the page.

---

## 📖 Next Steps

Now that you can create admins and teachers, you might want to:

1. **Bulk Import**: Create a script to import multiple teachers from CSV
2. **Email Notifications**: Send welcome emails when accounts are created
3. **Password Reset**: Add functionality to reset forgotten passwords
4. **Role Permissions**: Add more granular permissions for different roles
5. **Delete Functionality**: Implement actual deletion (currently placeholder)
6. **Edit Functionality**: Add ability to edit existing admin/teacher details

---

## 🎓 Summary

Your School Dismissal Management System now has a complete admin and teacher management interface! Super admins can:

- ✅ Customize school branding
- ✅ Create and manage administrators
- ✅ Promote/demote admin permissions
- ✅ Create and manage teachers
- ✅ All from one convenient Settings tab

Everything is secure, validated, and user-friendly. Start by promoting yourself to super admin, then add your entire school staff!

🎉 **Happy Managing!**
