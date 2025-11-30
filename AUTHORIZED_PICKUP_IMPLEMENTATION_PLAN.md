# Authorized Pickup System - Implementation Plan

## Overview
Full account system for authorized pickup persons with email-based verification codes.

## ✅ Completed So Far

### 1. Database Schema
- ✅ Created migration `0006_add_authorized_person_accounts.sql`
- ✅ New table: `authorized_persons` (accounts for pickup persons)
- ✅ Updated table: `authorized_pickup_persons` (links persons to children)
- ✅ Updated `schema.ts` with new types

### 2. Schema Changes
**`authorized_persons` table:**
- id, email (unique), name, phone
- passwordHash, activationToken
- isActive, activatedAt, createdAt

**`authorized_pickup_persons` table (updated):**
- Added: authorizedPersonId, childId
- Added: expiresAt, usedAt (for verification codes)
- Keeps: parentId, name, relationship, verificationCode, isActive

## 🚧 Remaining Implementation

### 3. Storage Layer (`server/storage.ts`)
Add methods to IStorage interface and implement in PostgresStorage & MemStorage:

```typescript
// Authorized Person methods
getAuthorizedPerson(id: string): Promise<AuthorizedPerson | undefined>
getAuthorizedPersonByEmail(email: string): Promise<AuthorizedPerson | undefined>
createAuthorizedPerson(person: InsertAuthorizedPerson): Promise<AuthorizedPerson>
updateAuthorizedPerson(id: string, updates: Partial<InsertAuthorizedPerson>): Promise<AuthorizedPerson>
activateAuthorizedPerson(token: string): Promise<AuthorizedPerson | undefined>

// Authorized Pickup Link methods
createAuthorizedPickupLink(link: InsertAuthorizedPickupPerson): Promise<AuthorizedPickupPerson>
getAuthorizedPickupsForPerson(personId: string): Promise<Array<AuthorizedPickupPerson & {child: Child}>>
getAuthorizedPickupsForChild(childId: string): Promise<Array<AuthorizedPickupPerson & {person: AuthorizedPerson}>>
verifyPickupCode(code: string, childId: string): Promise<AuthorizedPickupPerson | undefined>
markCodeAsUsed(id: string): Promise<void>
```

### 4. Backend API Endpoints (`server/routes.ts`)

#### Authorized Person Routes
```typescript
POST /api/authorized-person/register
  - Body: { email, name, phone, password }
  - Creates account, sends activation email
  - Returns: { id, email, name }

POST /api/authorized-person/activate
  - Body: { token }
  - Activates account
  - Returns: { success: boolean }

POST /api/authorized-person/login
  - Body: { email, password }
  - Returns: { sessionId, person: {...} }

GET /api/authorized-person/my-children
  - Requires auth
  - Returns: Array<{ child, relationship, verificationCode }>

POST /api/authorized-person/logout
  - Clears session
```

#### Parent Routes (Add Authorized Person)
```typescript
POST /api/authorized-pickup/add
  - Requires parent auth
  - Body: { authorizedPersonEmail, childId, relationship }
  - Validates person exists
  - Generates 6-digit code
  - Sends email with code
  - Returns: { link, verificationCode }

GET /api/authorized-pickup/search-person
  - Query: ?email=xxx
  - Returns: { exists: boolean, name?: string }
```

#### Teacher Routes (Verify Pickup)
```typescript
POST /api/authorized-pickup/verify
  - Requires teacher auth
  - Body: { verificationCode, childId }
  - Validates code is valid and not expired
  - Marks code as used
  - Returns: { valid: boolean, authorizedPerson: {...} }
```

### 5. Email Service (`server/email.ts`)

Create email service with templates:

```typescript
sendVerificationCode(to: string, childName: string, code: string, parentName: string)
sendActivationEmail(to: string, activationToken: string, name: string)
```

Email templates needed:
- **Verification Code Email**: "You've been authorized to pick up {childName}"
- **Activation Email**: "Welcome to Dismissify - Activate your account"

### 6. Frontend Pages

#### `/authorized-person/register` Page
- Form: email, name, phone, password
- Sends registration request
- Shows "Check your email to activate" message

#### `/authorized-person/activate/:token` Page
- Activates account via token
- Redirects to login

#### `/authorized-person/login` Page
- Form: email, password
- Redirects to authorized person dashboard

#### `/authorized-person/dashboard` Page
Shows:
- List of children they can pick up
- Each child shows:
  - Name, parent name, relationship
  - Current verification code
  - Code expiry
  - Status (active/expired/used)

#### Update `/parent/:parentId` Dashboard
Replace current "Add Authorized Person" form:
- **Search field**: Enter authorized person's email
- **Shows**: If found, display name for confirmation
- **Select**: Which child
- **Enter**: Relationship
- **Submit**: Generates code, sends email
- **List**: Shows all authorized persons with codes

### 7. Teacher Interface Updates

Add verification code input to release flow:
- When releasing child, option to check "Authorized Person Pickup"
- Input field for verification code
- Validates code before releasing

## Workflow Example

1. **Grandma** registers at `/authorized-person/register`
   - Email: grandma@example.com
   - Name: Mary Smith
   - Creates password

2. **Grandma** activates account via email link

3. **Parent** (Sarah) adds Grandma to pick up Emma:
   - Goes to parent dashboard
   - Enters grandma@example.com
   - Selects child: Emma
   - Relationship: Grandmother
   - Clicks "Authorize"

4. **System**:
   - Generates code: 847293
   - Sends email to grandma@example.com:
     ```
     Subject: You're authorized to pick up Emma Johnson

     Hi Mary,

     Sarah Johnson has authorized you to pick up Emma Johnson from school.

     Your verification code: 847293

     This code is valid for 7 days.

     When you arrive for pickup, provide this code to the teacher.
     ```

5. **Grandma** logs into dashboard:
   - Sees: "Emma Johnson - Code: 847293 - Expires in 6 days"

6. **At pickup**:
   - Grandma tells teacher: "847293"
   - Teacher enters code in system
   - System validates and releases Emma

## Security Features

- ✅ Email verification required for authorized persons
- ✅ Verification codes expire after 7 days
- ✅ Codes can only be used once
- ✅ Codes tied to specific child
- ✅ Parent can revoke authorization anytime
- ✅ Audit trail of all pickups

## Next Steps

Should I proceed with implementing:
1. Storage layer methods?
2. Backend API endpoints?
3. Email service?
4. Frontend pages?
5. All of the above?

Estimated time: 2-3 hours for complete implementation.
