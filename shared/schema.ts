import { sql } from "drizzle-orm";
import { pgTable, text, varchar, timestamp, boolean, real } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Parent table for parent users
export const parents = pgTable("parents", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  role: text("role").notNull().default("parent"),
  passwordHash: text("password_hash"), // Hashed password
  activationToken: text("activation_token"), // Token for email verification
  isActive: boolean("is_active").notNull().default(false), // Account activation status
  activatedAt: timestamp("activated_at"), // When account was activated
  phoneNumber: text("phone_number"), // For SMS notifications
  languagePreference: text("language_preference").notNull().default("en"), // en, es, zh
  notificationsEnabled: boolean("notifications_enabled").notNull().default(true),
  smsEnabled: boolean("sms_enabled").notNull().default(false),
  createdAt: timestamp("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Children table
export const children = pgTable("children", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  carNumber: text("car_number").notNull(),
  parentId: varchar("parent_id").notNull(),
  schoolId: varchar("school_id").notNull(), // children must belong to a school
  photoUrl: text("photo_url"), // Photo for verification
  specialInstructions: text("special_instructions"), // Custody, medical, etc.
  grade: text("grade"), // Grade level
  teacherName: text("teacher_name"), // Assigned teacher
  qrCode: text("qr_code"), // Unique QR code for check-in
  dateOfBirth: timestamp("date_of_birth"), // For age verification (COPPA/GDPR compliance)
});

// Check-in events table
export const checkInEvents = pgTable("check_in_events", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  childId: varchar("child_id").notNull(),
  parentId: varchar("parent_id").notNull(),
  checkedInAt: timestamp("checked_in_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  dismissedAt: timestamp("dismissed_at"),
  status: text("status").notNull().default("checked_in"), // checked_in, dismissed
  // Analytics fields
  checkedInBy: text("checked_in_by").notNull().default("parent"), // parent, authorized_pickup
  checkedInByName: text("checked_in_by_name"), // Name of person who checked in
  authorizedPickupPersonId: varchar("authorized_pickup_person_id"), // If checked in by authorized person
  waitTimeMinutes: varchar("wait_time_minutes"), // Calculated wait time for analytics
  dayOfWeek: text("day_of_week"), // Monday, Tuesday, etc.
  hourOfDay: varchar("hour_of_day"), // 0-23 for time analytics
});

// Teachers table
export const teachers = pgTable("teachers", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  role: text("role").notNull().default("teacher"),
  passwordHash: text("password_hash"), // Hashed password
  activationToken: text("activation_token"), // Token for email verification
  isActive: boolean("is_active").notNull().default(false), // Account activation status
  activatedAt: timestamp("activated_at"), // When account was activated
  schoolId: varchar("school_id").notNull(), // teachers must belong to a school
  createdAt: timestamp("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Authorized persons table (people who can pick up children)
export const authorizedPersons = pgTable("authorized_persons", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  phone: text("phone"),
  passwordHash: text("password_hash"),
  activationToken: text("activation_token"),
  isActive: boolean("is_active").notNull().default(false),
  activatedAt: timestamp("activated_at"),
  createdAt: timestamp("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Authorized pickup persons table (links authorized persons to children)
export const authorizedPickupPersons = pgTable("authorized_pickup_persons", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  parentId: varchar("parent_id").notNull(),
  authorizedPersonId: varchar("authorized_person_id"),
  childId: varchar("child_id"),
  name: text("name").notNull(),
  relationship: text("relationship").notNull(), // grandparent, babysitter, family friend, etc.
  verificationCode: text("verification_code").notNull(),
  expiresAt: timestamp("expires_at"),
  usedAt: timestamp("used_at"),
  isActive: boolean("is_active").notNull().default(true), // boolean active status
  createdAt: timestamp("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Counties table for multi-county support
export const counties = pgTable("counties", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(), // e.g., "Fairfax County", "Loudoun County"
  state: text("state").notNull(), // e.g., "VA", "MD"
  contactEmail: text("contact_email"),
  contactPhone: text("contact_phone"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: timestamp("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Schools table for multi-school support
export const schools = pgTable("schools", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(), // URL-friendly identifier (e.g., "floris-elementary")
  countyId: varchar("county_id"), // null for schools not associated with a county
  address: text("address"),
  city: text("city"),
  state: text("state"),
  zipCode: text("zip_code"),
  phoneNumber: text("phone_number"),
  email: text("email"),
  dismissalTime: text("dismissal_time"), // School dismissal time in HH:MM format (e.g., "15:00" for 3:00 PM)
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: timestamp("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Admin users table for analytics access
export const admins = pgTable("admins", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  role: text("role").notNull().default("admin"), // admin, county_admin, school_admin, platform_admin
  passwordHash: text("password_hash"), // Hashed password
  activationToken: text("activation_token"), // Token for email verification
  isActive: boolean("is_active").notNull().default(false), // Account activation status
  activatedAt: timestamp("activated_at"), // When account was activated
  schoolId: varchar("school_id"), // null for county/platform admins
  countyId: varchar("county_id"), // null for platform admins
  isSuperAdmin: boolean("is_super_admin").notNull().default(false), // Platform super admin (can see everything)
  isCountySuperAdmin: boolean("is_county_super_admin").notNull().default(false), // Deprecated - use countyId instead
  createdAt: timestamp("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Geofences table for school boundaries and pickup zones
export const geofences = pgTable("geofences", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(), // e.g., "Main School Pickup Zone", "Emergency Exit Zone"
  type: text("type").notNull().default("pickup_zone"), // pickup_zone, restricted_area, etc.
  centerLat: real("center_lat").notNull(),
  centerLng: real("center_lng").notNull(),
  radius: real("radius").notNull(), // in meters
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: timestamp("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Location tracking for authorized pickup persons
export const locationTracking = pgTable("location_tracking", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sessionId: varchar("session_id").notNull(), // Links to authorized pickup session
  latitude: real("latitude").notNull(),
  longitude: real("longitude").notNull(),
  accuracy: real("accuracy"), // GPS accuracy in meters
  timestamp: timestamp("timestamp").notNull().default(sql`CURRENT_TIMESTAMP`),
  isInGeofence: boolean("is_in_geofence").notNull().default(false),
  geofenceId: varchar("geofence_id"), // Which geofence they're in
});

// Geofence events for tracking entry/exit
export const geofenceEvents = pgTable("geofence_events", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sessionId: varchar("session_id").notNull(),
  geofenceId: varchar("geofence_id").notNull(),
  eventType: text("event_type").notNull(), // enter, exit
  latitude: real("latitude").notNull(),
  longitude: real("longitude").notNull(),
  timestamp: timestamp("timestamp").notNull().default(sql`CURRENT_TIMESTAMP`),
});

// School announcements table
export const announcements = pgTable("announcements", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  message: text("message").notNull(),
  priority: text("priority").notNull().default("normal"), // low, normal, high, urgent
  createdBy: varchar("created_by").notNull(), // admin ID
  createdAt: timestamp("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  expiresAt: timestamp("expires_at"), // Optional expiration
  isActive: boolean("is_active").notNull().default(true),
});

// Pickup zones table (multiple pickup locations)
export const pickupZones = pgTable("pickup_zones", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(), // "Front Door", "Back Entrance", "Gym"
  description: text("description"),
  color: text("color").notNull().default("#3b82f6"), // Color for UI display
  centerLat: real("center_lat"), // Geofence center latitude
  centerLng: real("center_lng"), // Geofence center longitude
  radius: real("radius").default(50), // Geofence radius in meters, default 50m
  isActive: boolean("is_active").notNull().default(true),
  capacity: varchar("capacity"), // Max cars at once
  createdAt: timestamp("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Carpool groups table
export const carpools = pgTable("carpools", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(), // "Smith-Johnson Carpool"
  organizerId: varchar("organizer_id").notNull(), // Parent who organized
  createdAt: timestamp("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  isActive: boolean("is_active").notNull().default(true),
});

// Carpool members table
export const carpoolMembers = pgTable("carpool_members", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  carpoolId: varchar("carpool_id").notNull(),
  parentId: varchar("parent_id").notNull(),
  childId: varchar("child_id").notNull(),
  pickupOrder: varchar("pickup_order"), // 1, 2, 3, etc.
  joinedAt: timestamp("joined_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Dismissal schedules table
export const dismissalSchedules = pgTable("dismissal_schedules", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(), // "Regular Schedule", "Early Release"
  dayOfWeek: text("day_of_week"), // monday, tuesday, etc. (null = all days)
  dismissalTime: text("dismissal_time").notNull(), // "15:30"
  grade: text("grade"), // Specific grade (null = all grades)
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Late pickup tracking table
export const latePickups = pgTable("late_pickups", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  parentId: varchar("parent_id").notNull(),
  childId: varchar("child_id").notNull(),
  checkInId: varchar("check_in_id").notNull(),
  minutesLate: varchar("minutes_late").notNull(),
  dismissedAt: timestamp("dismissed_at").notNull(),
  createdAt: timestamp("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

// SMS notifications log
export const smsNotifications = pgTable("sms_notifications", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  parentId: varchar("parent_id").notNull(),
  phoneNumber: text("phone_number").notNull(),
  message: text("message").notNull(),
  status: text("status").notNull().default("pending"), // pending, sent, failed
  sentAt: timestamp("sent_at"),
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Staff permissions table
export const staffPermissions = pgTable("staff_permissions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  staffId: varchar("staff_id").notNull(), // teacher or admin ID
  staffType: text("staff_type").notNull(), // teacher, admin
  canRelease: boolean("can_release").notNull().default(true),
  canViewAnalytics: boolean("can_view_analytics").notNull().default(false),
  canManageAnnouncements: boolean("can_manage_announcements").notNull().default(false),
  canManageSchedules: boolean("can_manage_schedules").notNull().default(false),
  createdAt: timestamp("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

// COMPLIANCE TABLES (FERPA, COPPA, GDPR)

// Privacy consent records - tracks parental consent for children under 13/16
export const privacyConsents = pgTable("privacy_consents", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  parentId: varchar("parent_id").notNull(),
  childId: varchar("child_id"), // null if consent is for parent data only
  consentType: text("consent_type").notNull(), // coppa_parental, gdpr_data_processing, ferpa_disclosure, marketing
  consentGiven: boolean("consent_given").notNull(),
  consentDate: timestamp("consent_date").notNull().default(sql`CURRENT_TIMESTAMP`),
  ipAddress: text("ip_address"), // For verification
  userAgent: text("user_agent"), // Browser info for verification
  withdrawnAt: timestamp("withdrawn_at"), // When consent was revoked
  expiresAt: timestamp("expires_at"), // Some consents expire
});

// Audit log for data access and modifications (FERPA/GDPR requirement)
export const auditLogs = pgTable("audit_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(), // Who performed the action
  userType: text("user_type").notNull(), // parent, teacher, admin, authorized_pickup
  action: text("action").notNull(), // view, create, update, delete, export
  resourceType: text("resource_type").notNull(), // child, parent, check_in, etc.
  resourceId: varchar("resource_id"), // ID of the affected resource
  changes: text("changes"), // JSON string of what changed
  ipAddress: text("ip_address"),
  timestamp: timestamp("timestamp").notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Data subject requests (GDPR rights: access, rectification, erasure, portability)
export const dataSubjectRequests = pgTable("data_subject_requests", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  requesterId: varchar("requester_id").notNull(), // Parent ID
  requestType: text("request_type").notNull(), // access, rectification, erasure, portability, restriction
  status: text("status").notNull().default("pending"), // pending, in_progress, completed, rejected
  requestDetails: text("request_details"), // Specific details of the request
  responseDetails: text("response_details"), // How it was resolved
  requestedAt: timestamp("requested_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  completedAt: timestamp("completed_at"),
  completedBy: varchar("completed_by"), // Admin who completed it
});

// Privacy policy acceptance tracking
export const privacyPolicyAcceptances = pgTable("privacy_policy_acceptance", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  userType: text("user_type").notNull(), // parent, teacher, admin
  policyVersion: text("policy_version").notNull(), // "1.0", "1.1", etc.
  acceptedAt: timestamp("accepted_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  ipAddress: text("ip_address"),
});

// Data retention tracking - when data should be deleted
export const dataRetentionSchedule = pgTable("data_retention_schedule", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  resourceType: text("resource_type").notNull(), // check_in_events, announcements, etc.
  resourceId: varchar("resource_id").notNull(),
  retentionPeriodDays: varchar("retention_period_days").notNull(), // How long to keep
  createdAt: timestamp("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  scheduledDeletionAt: timestamp("scheduled_deletion_at").notNull(),
  deletedAt: timestamp("deleted_at"), // When actually deleted
});

// System settings table for admin configuration
export const systemSettings = pgTable("system_settings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  settingKey: text("setting_key").notNull().unique(), // e.g., "notification_threshold", "email_enabled"
  settingValue: text("setting_value").notNull(), // JSON string for complex values
  settingType: text("setting_type").notNull().default("string"), // string, number, boolean, json
  description: text("description"), // Human-readable description
  category: text("category").notNull().default("general"), // general, notifications, security, dismissal
  updatedBy: varchar("updated_by"), // Admin ID who last updated
  updatedAt: timestamp("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  createdAt: timestamp("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

// School customization table for school-specific branding and settings
export const schoolCustomizations = pgTable("school_customizations", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  schoolName: text("school_name").notNull().default("School Dismissal System"),
  schoolLogo: text("school_logo"), // URL to logo image
  primaryColor: text("primary_color").notNull().default("#3b82f6"),
  secondaryColor: text("secondary_color").notNull().default("#10b981"),
  accentColor: text("accent_color").notNull().default("#f59e0b"),
  timezone: text("timezone").notNull().default("America/New_York"),
  contactEmail: text("contact_email"),
  contactPhone: text("contact_phone"),
  address: text("address"),
  dismissalStartTime: text("dismissal_start_time").default("14:30"), // HH:mm format
  dismissalEndTime: text("dismissal_end_time").default("15:30"),
  maxWaitTimeMinutes: real("max_wait_time_minutes").default(30),
  enableGeofencing: boolean("enable_geofencing").notNull().default(true),
  enableSmsNotifications: boolean("enable_sms_notifications").notNull().default(false),
  updatedBy: varchar("updated_by"), // Super admin ID who last updated
  updatedAt: timestamp("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  createdAt: timestamp("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

// Insert schemas
export const insertParentSchema = createInsertSchema(parents).pick({
  email: true,
  name: true,
});

export const insertChildSchema = createInsertSchema(children).pick({
  name: true,
  carNumber: true,
  parentId: true,
  schoolId: true,
  photoUrl: true,
  specialInstructions: true,
  grade: true,
  teacherName: true,
});

export const insertCheckInEventSchema = createInsertSchema(checkInEvents).pick({
  childId: true,
  parentId: true,
  checkedInBy: true,
  checkedInByName: true,
  authorizedPickupPersonId: true,
});

export const insertTeacherSchema = createInsertSchema(teachers).pick({
  email: true,
  name: true,
  schoolId: true,
});

export const insertAuthorizedPersonSchema = createInsertSchema(authorizedPersons).pick({
  email: true,
  name: true,
  phone: true,
  passwordHash: true,
});

export const insertAuthorizedPickupPersonSchema = createInsertSchema(authorizedPickupPersons).pick({
  parentId: true,
  authorizedPersonId: true,
  childId: true,
  name: true,
  relationship: true,
  verificationCode: true,
  expiresAt: true,
});

export const insertCountySchema = createInsertSchema(counties).pick({
  name: true,
  state: true,
  contactEmail: true,
  contactPhone: true,
});

export const insertAdminSchema = createInsertSchema(admins).pick({
  email: true,
  name: true,
  role: true,
  schoolId: true,
  countyId: true,
  isSuperAdmin: true,
  isCountySuperAdmin: true,
});

export const insertGeofenceSchema = createInsertSchema(geofences).pick({
  name: true,
  type: true,
  centerLat: true,
  centerLng: true,
  radius: true,
});

export const insertLocationTrackingSchema = createInsertSchema(locationTracking).pick({
  sessionId: true,
  latitude: true,
  longitude: true,
  accuracy: true,
  isInGeofence: true,
  geofenceId: true,
});

export const insertGeofenceEventSchema = createInsertSchema(geofenceEvents).pick({
  sessionId: true,
  geofenceId: true,
  eventType: true,
  latitude: true,
  longitude: true,
});

export const insertAnnouncementSchema = createInsertSchema(announcements).pick({
  title: true,
  message: true,
  priority: true,
  createdBy: true,
  expiresAt: true,
}).extend({
  priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
  expiresAt: z.coerce.date().optional().nullable(),
});

export const insertPickupZoneSchema = createInsertSchema(pickupZones).pick({
  name: true,
  description: true,
  color: true,
  centerLat: true,
  centerLng: true,
  radius: true,
  capacity: true,
});

export const insertCarpoolSchema = createInsertSchema(carpools).pick({
  name: true,
  organizerId: true,
});

export const insertCarpoolMemberSchema = createInsertSchema(carpoolMembers).pick({
  carpoolId: true,
  parentId: true,
  childId: true,
  pickupOrder: true,
});

export const insertDismissalScheduleSchema = createInsertSchema(dismissalSchedules).pick({
  name: true,
  dayOfWeek: true,
  dismissalTime: true,
  grade: true,
});

export const insertLatePickupSchema = createInsertSchema(latePickups).pick({
  parentId: true,
  childId: true,
  checkInId: true,
  minutesLate: true,
  dismissedAt: true,
});

export const insertSmsNotificationSchema = createInsertSchema(smsNotifications).pick({
  parentId: true,
  phoneNumber: true,
  message: true,
});

export const insertStaffPermissionSchema = createInsertSchema(staffPermissions).pick({
  staffId: true,
  staffType: true,
  canRelease: true,
  canViewAnalytics: true,
  canManageAnnouncements: true,
  canManageSchedules: true,
});

// Compliance schemas
export const insertPrivacyConsentSchema = createInsertSchema(privacyConsents).pick({
  parentId: true,
  childId: true,
  consentType: true,
  consentGiven: true,
  ipAddress: true,
  userAgent: true,
});

export const insertAuditLogSchema = createInsertSchema(auditLogs).pick({
  userId: true,
  userType: true,
  action: true,
  resourceType: true,
  resourceId: true,
  changes: true,
  ipAddress: true,
});

export const insertDataSubjectRequestSchema = createInsertSchema(dataSubjectRequests).pick({
  requesterId: true,
  requestType: true,
  requestDetails: true,
});

export const insertPrivacyPolicyAcceptanceSchema = createInsertSchema(privacyPolicyAcceptances).pick({
  userId: true,
  userType: true,
  policyVersion: true,
  ipAddress: true,
});

export const insertDataRetentionScheduleSchema = createInsertSchema(dataRetentionSchedule).pick({
  resourceType: true,
  resourceId: true,
  retentionPeriodDays: true,
  scheduledDeletionAt: true,
});

export const insertSystemSettingSchema = createInsertSchema(systemSettings).pick({
  settingKey: true,
  settingValue: true,
  settingType: true,
  description: true,
  category: true,
  updatedBy: true,
});

// Types
export type InsertParent = z.infer<typeof insertParentSchema>;
export type Parent = typeof parents.$inferSelect;

export type InsertChild = z.infer<typeof insertChildSchema>;
export type Child = typeof children.$inferSelect;

export type InsertCheckInEvent = z.infer<typeof insertCheckInEventSchema>;
export type CheckInEvent = typeof checkInEvents.$inferSelect;

export type InsertTeacher = z.infer<typeof insertTeacherSchema>;
export type Teacher = typeof teachers.$inferSelect;

export type InsertAuthorizedPerson = z.infer<typeof insertAuthorizedPersonSchema>;
export type AuthorizedPerson = typeof authorizedPersons.$inferSelect;

export type InsertAuthorizedPickupPerson = z.infer<typeof insertAuthorizedPickupPersonSchema>;
export type AuthorizedPickupPerson = typeof authorizedPickupPersons.$inferSelect;

export type InsertAdmin = z.infer<typeof insertAdminSchema>;
export type School = typeof schools.$inferSelect;
export type InsertSchool = typeof schools.$inferInsert;

export type Admin = typeof admins.$inferSelect;

export type InsertCounty = z.infer<typeof insertCountySchema>;
export type County = typeof counties.$inferSelect;

export type InsertGeofence = z.infer<typeof insertGeofenceSchema>;
export type Geofence = typeof geofences.$inferSelect;

export type InsertLocationTracking = z.infer<typeof insertLocationTrackingSchema>;
export type LocationTracking = typeof locationTracking.$inferSelect;

export type InsertGeofenceEvent = z.infer<typeof insertGeofenceEventSchema>;
export type GeofenceEvent = typeof geofenceEvents.$inferSelect;

export type InsertAnnouncement = z.infer<typeof insertAnnouncementSchema>;
export type Announcement = typeof announcements.$inferSelect;

export type InsertPickupZone = z.infer<typeof insertPickupZoneSchema>;
export type PickupZone = typeof pickupZones.$inferSelect;

export type InsertCarpool = z.infer<typeof insertCarpoolSchema>;
export type Carpool = typeof carpools.$inferSelect;

export type InsertCarpoolMember = z.infer<typeof insertCarpoolMemberSchema>;
export type CarpoolMember = typeof carpoolMembers.$inferSelect;

export type InsertDismissalSchedule = z.infer<typeof insertDismissalScheduleSchema>;
export type DismissalSchedule = typeof dismissalSchedules.$inferSelect;

export type InsertLatePickup = z.infer<typeof insertLatePickupSchema>;
export type LatePickup = typeof latePickups.$inferSelect;

export type InsertSmsNotification = z.infer<typeof insertSmsNotificationSchema>;
export type SmsNotification = typeof smsNotifications.$inferSelect;

export type InsertStaffPermission = z.infer<typeof insertStaffPermissionSchema>;
export type StaffPermission = typeof staffPermissions.$inferSelect;

export type InsertPrivacyConsent = z.infer<typeof insertPrivacyConsentSchema>;
export type PrivacyConsent = typeof privacyConsents.$inferSelect;

export type InsertAuditLog = z.infer<typeof insertAuditLogSchema>;
export type AuditLog = typeof auditLogs.$inferSelect;

export type InsertDataSubjectRequest = z.infer<typeof insertDataSubjectRequestSchema>;
export type DataSubjectRequest = typeof dataSubjectRequests.$inferSelect;

export type InsertPrivacyPolicyAcceptance = z.infer<typeof insertPrivacyPolicyAcceptanceSchema>;
export type PrivacyPolicyAcceptance = typeof privacyPolicyAcceptances.$inferSelect;

export type InsertDataRetentionSchedule = z.infer<typeof insertDataRetentionScheduleSchema>;
export type DataRetentionSchedule = typeof dataRetentionSchedule.$inferSelect;

export type InsertSystemSetting = z.infer<typeof insertSystemSettingSchema>;
export type SystemSetting = typeof systemSettings.$inferSelect;

export type SchoolCustomization = typeof schoolCustomizations.$inferSelect;
export type InsertSchoolCustomization = typeof schoolCustomizations.$inferInsert;

// Push subscriptions table for web push notifications
export const pushSubscriptions = pgTable("push_subscriptions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  parentId: varchar("parent_id").notNull(),
  endpoint: text("endpoint").notNull().unique(),
  p256dhKey: text("p256dh_key").notNull(),
  authKey: text("auth_key").notNull(),
  userAgent: text("user_agent"), // For identifying device
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  lastUsedAt: timestamp("last_used_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const insertPushSubscriptionSchema = createInsertSchema(pushSubscriptions).pick({
  parentId: true,
  endpoint: true,
  p256dhKey: true,
  authKey: true,
  userAgent: true,
});

export type PushSubscription = typeof pushSubscriptions.$inferSelect;
export type InsertPushSubscription = z.infer<typeof insertPushSubscriptionSchema>;
