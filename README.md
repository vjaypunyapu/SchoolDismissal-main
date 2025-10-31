# School Dismissal Management System

A comprehensive web application for managing school dismissal processes with real-time communication between parents, teachers, and administrators.

## Features

### Parent Features
- **Secure Login**: Email-based authentication for parents
- **Real-time Dismissal Requests**: Submit dismissal requests with student information
- **Live Status Updates**: Real-time updates on dismissal status via WebSocket
- **Dismissal History**: View past dismissal requests and their status

### Teacher Features
- **Teacher Dashboard**: Manage incoming dismissal requests
- **Student Verification**: Review and approve/deny dismissal requests
- **Real-time Communication**: Instant notifications for new requests
- **Batch Processing**: Handle multiple dismissal requests efficiently

### Admin Features
- **Secure Admin Access**: Email allowlist-based authentication
- **Analytics Dashboard**: Comprehensive dismissal analytics and insights
- **Dismissal History**: Complete audit trail of all dismissal activities
- **Key Metrics**: 
  - Total dismissals processed
  - Average wait times
  - Daily/hourly trends
  - Teacher performance metrics
  - Pickup distribution analysis

## Technology Stack

- **Frontend**: React 18, TypeScript, Tailwind CSS, shadcn/ui
- **Backend**: Node.js, Express, TypeScript
- **Real-time**: WebSocket connections
- **Database**: PostgreSQL with Drizzle ORM
- **Authentication**: Session-based with secure cookies
- **Build Tool**: Vite
- **Routing**: Wouter (lightweight React router)

## Getting Started

### Prerequisites
- Node.js 18 or higher
- npm or yarn package manager
- PostgreSQL 16 or later (or Docker to use the provided containers)

### Installation

1. **Clone the repository**:
```bash
git clone <your-repo-url>
cd school-dismissal-app
```

2. **Install dependencies**:
```bash
npm install
```

3. **Set up environment variables**:
Create a `.env` file in the root directory:
```env
SESSION_SECRET=your-secure-session-secret
ADMIN_EMAILS=admin1@school.edu,admin2@school.edu
DATABASE_URL=postgres://user:password@localhost:5432/school_dismissal
VITE_FIREBASE_API_KEY=your-firebase-api-key
VITE_FIREBASE_PROJECT_ID=your-firebase-project-id
VITE_FIREBASE_APP_ID=your-firebase-app-id
```

4. **Start the development server**:
```bash
npm run dev
```

The application will be available at `http://localhost:5000`

### Mobile Companion App (Expo)

1. Install the Expo CLI prerequisites (Node.js 18+, Android Studio or Xcode simulators if you want to run locally).
2. Install the mobile dependencies:

```bash
cd mobile
npm install
```

3. Provide the API base URL that the mobile app should use. When developing locally with the default server port, you can create a `.env` file inside `mobile/` with:

```env
EXPO_PUBLIC_API_BASE_URL=http://localhost:5000
```

4. Start the Expo development server:

```bash
npx expo start
```

You can use the Expo Go app or an emulator to run the companion experience for parents and authorized pickup persons. The mobile client reuses the same REST API that powers the web dashboards, so ensure the backend server is running before launching Expo.

### Database Setup

1. Start a PostgreSQL instance and create a database (for example `school_dismissal`).
2. Update `DATABASE_URL` in your `.env` file to point to the running database.
3. Apply the schema using Drizzle:

```bash
npm run db:push
```

This command is idempotent and can be run repeatedly to sync schema changes.

### Running with Docker

1. Install Docker and Docker Compose.
2. Copy the `.env` file or adjust environment variables inside `docker-compose.yml` as needed.
3. Build and start the full stack (application + PostgreSQL) with:

```bash
docker compose up --build
```

The compose file seeds a PostgreSQL instance with default credentials and runs database migrations automatically before starting the API. The web application will be available at `http://localhost:5000`.

## Usage

### For Parents
1. Navigate to the parent login page
2. Enter your email address to authenticate
3. Submit dismissal requests with student information
4. Monitor real-time status updates
5. View dismissal history

### For Teachers
1. Access the teacher login page
2. Authenticate with your teacher credentials
3. Review incoming dismissal requests
4. Approve or deny requests with comments
5. Track processed dismissals

### For Administrators
1. Click "School administrator? Access admin dashboard" on the parent login page
2. Login with an authorized admin email (must be in ADMIN_EMAILS allowlist)
3. Access comprehensive analytics and reports
4. Monitor system usage and performance metrics

## API Endpoints

### Authentication
- `POST /api/auth/parent-login` - Parent authentication
- `POST /api/auth/teacher-login` - Teacher authentication
- `POST /api/auth/admin-login` - Admin authentication
- `POST /api/auth/logout` - Logout (all roles)
- `GET /api/health` - Lightweight health check for monitoring/uptime systems

### Dismissals
- `GET /api/dismissals` - Get all dismissals (filtered by role)
- `POST /api/dismissals` - Create new dismissal request
- `PATCH /api/dismissals/:id` - Update dismissal status

### Admin Analytics
- `GET /api/admin/dismissals` - Get dismissal history with analytics
- `GET /api/admin/analytics` - Get comprehensive analytics data

### WebSocket Events
- `dismissal_created` - New dismissal request submitted
- `dismissal_updated` - Dismissal status changed
- `dismissal_history_updated` - History data refreshed

## Project Structure

```
├── client/                 # Frontend React application
│   ├── src/
│   │   ├── components/     # Reusable UI components
│   │   ├── pages/          # Application pages
│   │   ├── hooks/          # Custom React hooks
│   │   ├── lib/            # Utility libraries
│   │   └── App.tsx         # Main application component
├── mobile/                 # Expo React Native companion app
│   ├── App.tsx             # Entry point with role selection
│   └── src/                # Screens, shared config, and API helpers
├── server/                 # Backend Express server
│   ├── index.ts           # Server entry point
│   ├── routes.ts          # API route definitions
│   ├── storage.ts         # Data storage interface
│   └── vite.ts            # Vite development server
├── shared/                # Shared TypeScript definitions
│   └── schema.ts          # Database schema and types
└── package.json           # Project dependencies
```

## Configuration

### Admin Access
To grant admin access, add email addresses to the `ADMIN_EMAILS` environment variable:
```env
ADMIN_EMAILS=principal@school.edu,admin@school.edu,superintendent@district.edu
```

### Security Features
- **HttpOnly Cookies**: Secure session management
- **Email Allowlisting**: Restricted admin access
- **Session Validation**: Automatic session expiry
- **CSRF Protection**: Cross-site request forgery prevention

## Analytics Features

The admin dashboard provides:

- **Overview Metrics**: Total dismissals, average wait time, success rate
- **Dismissal History**: Searchable and filterable dismissal records
- **Time-based Analytics**: Daily and hourly dismissal patterns
- **Teacher Performance**: Processing times and approval rates
- **Wait Time Analysis**: Student wait time distributions
- **Pickup Analytics**: Authorized vs. parent pickup statistics

## Development

### Running in Development Mode
```bash
npm run dev
```

### Building for Production
```bash
npm run build
```

### TypeScript Type Checking
```bash
npm run type-check
```

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/new-feature`
3. Commit your changes: `git commit -m 'Add new feature'`
4. Push to the branch: `git push origin feature/new-feature`
5. Submit a pull request

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Running on Your Local Machine

### Prerequisites
- **Node.js**: Version 20.19+ or 22.12+ (check with `node -v`)
- **npm**: Comes with Node.js (check with `npm -v`)
- **Git**: For cloning the repository
- **PostgreSQL**: Version 16+ (or Docker for containerized setup)

### Step-by-Step Local Setup

1. **Clone or Download the Project**
   ```bash
   # If from GitHub/Git repository:
   git clone <repository-url>
   cd school-dismissal-app
   
   # Or download and extract the project files to a folder
   ```

2. **Install Dependencies**
   ```bash
   npm install
   ```

3. **Set Up Environment Variables**
   
   Create a `.env` file in the root directory with the following variables:
   ```env
   # Required: Session security
   SESSION_SECRET=your-secure-random-string-here

   # Required: Admin access (comma-separated email list)
   ADMIN_EMAILS=admin@yourschool.edu,principal@yourschool.edu

   # Required: Database connection string
   DATABASE_URL=postgres://user:password@localhost:5432/school_dismissal

   # Required: Google Maps integration
   VITE_GOOGLE_MAPS_API_KEY=your-google-maps-api-key
   
   # Required: Firebase configuration for real-time features
   VITE_FIREBASE_API_KEY=your-firebase-api-key
   VITE_FIREBASE_PROJECT_ID=your-firebase-project-id
   VITE_FIREBASE_APP_ID=your-firebase-app-id
   ```

   **How to Get API Keys:**
   - **Google Maps API**: Go to [Google Cloud Console](https://console.cloud.google.com/), enable Maps JavaScript API, and create credentials
   - **Firebase**: Create a project at [Firebase Console](https://console.firebase.google.com/) and copy the config values

4. **Start the Application**
   ```bash
   npm run dev
   ```
   
   The application will start on `http://localhost:5000`

5. **Access the Application**
   - **Parent Portal**: `http://localhost:5000` 
   - **Teacher Portal**: Click "Teacher Portal" on the homepage
   - **Admin Dashboard**: Click "School administrator? Access admin dashboard" on the parent login page

### Development Commands

```bash
# Start development server with hot reload
npm run dev

# Build for production
npm run build

# Run production build
npm start

# Type checking
npm run check

# Database operations (if using PostgreSQL)
npm run db:push
```

### Troubleshooting Local Setup

**Common Issues:**

1. **Port 5000 already in use**
   - The app runs on port 5000 by default
   - Close other applications using this port or change the port in the code

2. **Missing environment variables**
   - Make sure all required variables in `.env` are set
   - `ADMIN_EMAILS` must contain at least one comma-separated address to enable the admin portal
   - `SESSION_SECRET` should be at least 16 characters in production (a secure default is generated automatically for local development)
   - Check that there are no extra spaces or quotes around values

3. **Node.js version issues**
   - Update to Node.js 20.19+ or 22.12+
   - Use `nvm` (Node Version Manager) to manage versions

4. **Installation problems**
   - Clear npm cache: `npm cache clean --force`
   - Delete `node_modules` and `package-lock.json`, then run `npm install`

5. **Real-time features not working**
   - Ensure Firebase configuration is correct
   - Check browser console for WebSocket connection errors
   - Clear browser localStorage: Open DevTools > Console > type `localStorage.clear()`

### Local Development Features

- **Hot Reload**: Changes to code automatically update the browser
- **Real-time Updates**: WebSocket connections work locally
- **Geofencing**: GPS location features work on localhost (browser may ask for location permission)
- **All Features Available**: Parent, teacher, and admin portals fully functional

### Data Storage

- **Development Mode**: Uses in-memory storage (data resets on server restart)
- **Production Setup**: Can be configured with PostgreSQL database
- **Session Data**: Stored in memory with automatic cleanup

### Security Notes for Local Development

- Use a strong `SESSION_SECRET` (minimum 32 characters)
- Keep your `.env` file private and never commit it to version control
- API keys are for development only - use separate keys for production

## Support

For support and questions, please contact the development team or create an issue in the repository.

---

Built with ❤️ for safer and more efficient school dismissal processes.