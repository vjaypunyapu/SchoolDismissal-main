import 'express-session';

declare module 'express-session' {
  interface SessionData {
    userId?: string;
    email?: string;
    role?: 'parent' | 'teacher' | 'admin';
    name?: string;
  }
}
