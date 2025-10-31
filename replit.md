# School Dismissal Management System

## Overview

A comprehensive web application designed to streamline school dismissal processes with real-time communication between parents, teachers, and administrators. The system enables parents to check in their children for pickup, allows teachers to manage dismissal requests, and provides administrators with analytics and oversight capabilities. Built with modern web technologies, the application features real-time updates via WebSocket connections and a responsive user interface.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **React 18** with TypeScript for type safety and modern component patterns
- **Vite** as the build tool for fast development and optimized production builds
- **Wouter** for lightweight client-side routing instead of React Router
- **Tailwind CSS** with **shadcn/ui** component library for consistent, accessible UI design
- **TanStack React Query** for efficient server state management and caching
- Component-based architecture with reusable UI components organized in `/client/src/components/ui/`

### Backend Architecture
- **Node.js** with **Express** server providing RESTful API endpoints
- **TypeScript** throughout the backend for type consistency
- **Session-based authentication** using secure cookies instead of JWT tokens
- **WebSocket integration** for real-time notifications and updates
- **PostgreSQL database** with Drizzle ORM for persistent data storage
- Modular route organization in `/server/routes.ts` with comprehensive API endpoints

### Data Storage Solutions
- **Drizzle ORM** configured for PostgreSQL with schema definitions in `/shared/schema.ts`
- **PostgreSQL database** with persistent storage using Neon serverless database
- Database schema supports complex relationships: parents, children, teachers, check-in events, authorized pickup persons, and admin users
- Analytics-focused data structure with fields for wait times, pickup statistics, and temporal analysis
- Database connection managed through `/server/db.ts` with WebSocket support

### Authentication and Authorization
- **Email-based authentication** for all user types (parents, teachers, admins)
- **Session-based security** with secure cookie storage
- **Admin allowlist system** for administrative access control
- **Authorized pickup person verification** with unique verification codes
- Role-based access control distinguishing between parent, teacher, and admin permissions

### Real-time Communication
- **WebSocket server** integrated with Express for live updates at `/ws` path
- Real-time notifications for check-ins, dismissals, and status changes
- Custom WebSocket hook (`useWebSocket`) for client-side real-time functionality
- **Session-based WebSocket authentication** - All user types (parent, teacher, authorized pickup) authenticate with sessionId obtained from login
- **Targeted broadcasting** - Teachers broadcast to specific parent rooms via `parentClients` Map, keyed by parentId
- Event-driven architecture for immediate UI updates across all connected clients

### State Management
- **React Query** for server state management and automatic cache invalidation
- **Local state management** with React hooks for component-level state
- **Session persistence** using localStorage for user authentication state
- Optimistic updates with automatic rollback on API failures

## External Dependencies

### Core Framework Dependencies
- **@radix-ui** component primitives for accessible UI components
- **class-variance-authority** and **clsx** for dynamic CSS class management
- **react-hook-form** with **@hookform/resolvers** for form validation
- **zod** for runtime type validation and schema definition

### Database and ORM
- **drizzle-orm** and **drizzle-kit** for database operations and migrations
- **@neondatabase/serverless** as the PostgreSQL database provider
- **connect-pg-simple** for PostgreSQL session store integration

### Utility Libraries
- **date-fns** for date manipulation and formatting
- **nanoid** for generating unique identifiers
- **cookie-parser** for handling HTTP cookies
- **ws** (WebSocket) library for real-time communication

### Development and Build Tools
- **esbuild** for server-side bundling
- **tsx** for running TypeScript files in development
- **@replit/vite-plugin-runtime-error-modal** for enhanced development experience
- **@replit/vite-plugin-cartographer** and **@replit/vite-plugin-dev-banner** for Replit integration

### Optional Integrations
- **Firebase** configuration present for potential future authentication or real-time database features
- **Recharts** components available for data visualization in admin dashboard
- **Embla Carousel** for potential UI enhancements

## Privacy & Compliance

### Recent Security Updates (October 2025)

**Critical Security Fixes Applied:**
- Fixed parent login to set `parentSession` HttpOnly cookie for compliance route authentication
- Added session-based authentication to all compliance API endpoints
- Implemented Zod validation for all data subject requests, privacy consents, and audit log access
- Enhanced authorization checks to ensure users can only access their own data
- Fixed data-rights page to correctly retrieve parentId from localStorage
- Added "Back to Dashboard" navigation link in data rights portal

**Current Security Architecture:**
- Session-based authentication using secure cookies (HttpOnly, sameSite: strict, 24h expiration)
- All compliance routes validate session and enforce user-specific access control
- Audit logging tracks all sensitive operations with IP addresses
- Zod validation prevents malformed data from reaching the database

### Regulatory Compliance (FERPA, COPPA, GDPR)

The system is designed to comply with major privacy regulations protecting student and family data:

**FERPA Compliance (Family Educational Rights and Privacy Act)**
- Acts as "school official" with legitimate educational interest
- Student records used solely for dismissal management and safety
- No disclosure to third parties without consent (except as FERPA permits)
- Parents can review and request corrections to student records
- Audit logging of all data access and modifications

**COPPA Compliance (Children's Online Privacy Protection Act)**
- Parental consent required for children under 13
- Date of birth field added to children table for age verification
- Parents can review, delete, or refuse further data collection
- No use of children's data for marketing or advertising
- Heightened security measures for children's data
- Privacy consent tracking with revocation capability

**GDPR Compliance (General Data Protection Regulation)**
- Data subject rights portal for EU residents
- Right to Access: Export all personal data in JSON format
- Right to Rectification: Edit personal information
- Right to Erasure: Request data deletion
- Right to Portability: Download data in machine-readable format
- Right to Restriction: Limit processing activities
- Data retention policies and automated deletion schedules
- Privacy consent management with IP and user agent logging
- 72-hour data breach notification capability

### Compliance Implementation

**Database Schema (shared/schema.ts)**
- `privacyConsents` - Tracks parental consent for COPPA/GDPR
- `auditLogs` - Records all data access and changes (FERPA requirement)
- `dataSubjectRequests` - Manages GDPR rights requests (access, erasure, etc.)
- `privacyPolicyAcceptances` - Tracks policy acceptance with versioning
- `dataRetentionSchedule` - Automated data deletion based on retention policies
- `children.dateOfBirth` - Age verification for COPPA compliance

**API Endpoints (server/routes.ts)**
- `POST /api/data-subject-requests` - Submit GDPR rights requests
- `GET /api/data-subject-requests/:requesterId` - View request status
- `GET /api/data-export/:parentId` - Export all data (GDPR portability)
- `POST /api/privacy-consents` - Record parental consent
- `GET /api/privacy-consents/:parentId` - View consent history
- `POST /api/privacy-consents/:id/revoke` - Revoke consent
- `GET /api/audit-logs/:userId` - View data access audit trail

**User Interface**
- `/privacy-policy` - Comprehensive privacy policy covering all regulations
- `/data-rights` - Self-service portal for exercising GDPR rights
- Privacy links in parent dashboard footer
- "FERPA, COPPA & GDPR Compliant" badge

**Security Measures**
- Audit logging for all data operations (create, read, update, delete, export)
- IP address and user agent tracking for verification
- Session-based authentication with secure cookies
- Encryption in transit (TLS/SSL)
- Role-based access controls
- Data minimization - only collect necessary information

**Data Retention**
- Active student records: Duration of enrollment + current academic year
- Check-in/dismissal events: 3 years for safety/security
- Announcements: Until expiration or 1 year maximum
- Audit logs: 7 years for compliance purposes
- Parents can request earlier deletion via data subject requests

The application is designed with modularity and scalability in mind, allowing for easy migration from in-memory storage to a full PostgreSQL database and potential integration of additional services for enhanced functionality.