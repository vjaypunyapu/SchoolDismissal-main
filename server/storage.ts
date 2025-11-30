import * as schema from "@shared/schema";
import type {
  Parent,
  InsertParent,
  Child,
  InsertChild,
  Teacher,
  InsertTeacher,
  CheckInEvent,
  InsertCheckInEvent,
  AuthorizedPickupPerson,
  InsertAuthorizedPickupPerson,
  AuthorizedPerson,
  InsertAuthorizedPerson,
  Admin,
  InsertAdmin,
  Geofence,
  InsertGeofence,
  LocationTracking,
  InsertLocationTracking,
  GeofenceEvent,
  InsertGeofenceEvent,
  Announcement,
  InsertAnnouncement,
  PickupZone,
  InsertPickupZone,
  SystemSetting,
  InsertSystemSetting,
  SchoolCustomization,
  InsertSchoolCustomization,
  School,
  InsertSchool,
  County,
  InsertCounty,
} from "@shared/schema";
import { randomUUID } from "crypto";
import { drizzle } from "drizzle-orm/node-postgres";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import { and, desc, eq, inArray, or, isNull, gt } from "drizzle-orm";
import { generateSlug, ensureUniqueSlug } from "./utils/slug";

const { Pool } = pg;
import { config } from "./config";

const dbSchema = {
  parents: schema.parents,
  children: schema.children,
  checkInEvents: schema.checkInEvents,
  teachers: schema.teachers,
  authorizedPickupPersons: schema.authorizedPickupPersons,
  authorizedPersons: schema.authorizedPersons,
  admins: schema.admins,
  geofences: schema.geofences,
  locationTracking: schema.locationTracking,
  geofenceEvents: schema.geofenceEvents,
  announcements: schema.announcements,
  pickupZones: schema.pickupZones,
  systemSettings: schema.systemSettings,
  schoolCustomizations: schema.schoolCustomizations,
  schools: schema.schools,
  counties: schema.counties,
};

export interface IStorage {
  // Parent methods
  getParent(id: string): Promise<Parent | undefined>;
  getParentByEmail(email: string): Promise<Parent | undefined>;
  getParentByActivationToken(token: string): Promise<Parent | undefined>;
  createParent(parent: InsertParent): Promise<Parent>;
  updateParent(id: string, updates: Partial<InsertParent>): Promise<Parent | undefined>;
  deleteParent(id: string): Promise<boolean>;
  transferParentToSchool(parentId: string, newSchoolId: string): Promise<boolean>;
  getAllParentsWithChildren(): Promise<Array<Parent & { children: Child[] }>>;

  // Teacher methods
  getTeacher(id: string): Promise<Teacher | undefined>;
  getTeacherByEmail(email: string): Promise<Teacher | undefined>;
  getTeacherByActivationToken(token: string): Promise<Teacher | undefined>;
  getAllTeachers(): Promise<Teacher[]>;
  createTeacher(teacher: InsertTeacher): Promise<Teacher>;
  updateTeacher(id: string, updates: Partial<InsertTeacher>): Promise<Teacher | undefined>;
  deleteTeacher(id: string): Promise<boolean>;

  // Child methods
  getChild(id: string): Promise<Child | undefined>;
  getChildrenByParent(parentId: string): Promise<Child[]>;
  getChildByNameAndParent(name: string, parentId: string): Promise<Child | undefined>;
  getAllChildren(): Promise<Child[]>;
  createChild(child: InsertChild): Promise<Child>;
  deleteChild(id: string): Promise<boolean>;

  // Check-in event methods
  getCheckInEvent(id: string): Promise<CheckInEvent | undefined>;
  getActiveCheckIns(): Promise<CheckInEvent[]>;
  getAllCheckInEvents(): Promise<CheckInEvent[]>;
  getActiveCheckInByChild(childId: string): Promise<CheckInEvent | undefined>;
  getActiveCheckInsWithChildren(): Promise<Array<CheckInEvent & { child: Child }>>;
  createCheckInEvent(event: InsertCheckInEvent): Promise<CheckInEvent>;
  dismissCheckInEvent(id: string): Promise<CheckInEvent | undefined>;
  
  // Authorized person account methods
  getAuthorizedPerson(id: string): Promise<AuthorizedPerson | undefined>;
  getAuthorizedPersonByEmail(email: string): Promise<AuthorizedPerson | undefined>;
  getAuthorizedPersonByActivationToken(token: string): Promise<AuthorizedPerson | undefined>;
  getAuthorizedPersonBySessionId(sessionId: string): Promise<AuthorizedPerson | undefined>;
  createAuthorizedPerson(person: InsertAuthorizedPerson): Promise<AuthorizedPerson>;
  updateAuthorizedPerson(id: string, updates: Partial<InsertAuthorizedPerson>): Promise<AuthorizedPerson | undefined>;
  activateAuthorizedPerson(token: string): Promise<AuthorizedPerson | undefined>;

  // Authorized pickup person methods (links persons to children)
  getAuthorizedPickupPerson(id: string): Promise<AuthorizedPickupPerson | undefined>;
  getAuthorizedPickupPersonsByParent(parentId: string): Promise<AuthorizedPickupPerson[]>;
  getAuthorizedPickupsForPerson(personId: string): Promise<Array<AuthorizedPickupPerson & { child: Child; parent: Parent }>>;
  getAuthorizedPickupsForChild(childId: string): Promise<Array<AuthorizedPickupPerson & { authorizedPerson: AuthorizedPerson }>>;
  createAuthorizedPickupPerson(person: InsertAuthorizedPickupPerson): Promise<AuthorizedPickupPerson>;
  updateAuthorizedPickupPerson(id: string, isActive: boolean): Promise<AuthorizedPickupPerson | undefined>;
  deleteAuthorizedPickupPerson(id: string): Promise<boolean>;
  verifyPickupCode(verificationCode: string, childId: string): Promise<AuthorizedPickupPerson | undefined>;
  markPickupCodeAsUsed(id: string): Promise<void>;

  // Admin methods
  getAdminByEmail(email: string): Promise<Admin | undefined>;
  getAdminByActivationToken(token: string): Promise<Admin | undefined>;
  getAdminBySessionId(sessionId: string): Promise<Admin | undefined>;
  getAdmin(id: string): Promise<Admin | undefined>;
  getAllAdmins(): Promise<Admin[]>;
  createAdmin(admin: InsertAdmin): Promise<Admin>;
  updateAdmin(id: string, updates: Partial<InsertAdmin>): Promise<Admin | undefined>;
  
  // Analytics methods
  getDismissalHistory(startDate?: Date, endDate?: Date): Promise<CheckInEvent[]>;
  getDismissalAnalytics(): Promise<{
    totalDismissals: number;
    averageWaitTime: number;
    dailyStats: Array<{ date: string; count: number; avgWaitTime: number }>;
    hourlyDistribution: Array<{ hour: number; count: number }>;
    checkedInByStats: { parent: number; authorized_pickup: number };
  }>;
  
  // Helper methods
  getChildren(ids: string[]): Promise<Child[]>;
  
  // Geofence methods
  getGeofences(): Promise<Geofence[]>;
  getActiveGeofences(): Promise<Geofence[]>;
  createGeofence(geofence: InsertGeofence): Promise<Geofence>;
  updateGeofence(id: string, updates: Partial<InsertGeofence>): Promise<Geofence | undefined>;
  deleteGeofence(id: string): Promise<boolean>;
  
  // Location tracking methods
  recordLocation(tracking: InsertLocationTracking): Promise<LocationTracking>;
  getLocationHistory(sessionId: string): Promise<LocationTracking[]>;
  getLatestLocation(sessionId: string): Promise<LocationTracking | undefined>;
  
  // Geofence event methods
  recordGeofenceEvent(event: InsertGeofenceEvent): Promise<GeofenceEvent>;
  getGeofenceEvents(sessionId: string): Promise<GeofenceEvent[]>;

  // Announcement methods
  getAnnouncements(): Promise<Announcement[]>;
  getActiveAnnouncements(): Promise<Announcement[]>;
  getAnnouncement(id: string): Promise<Announcement | undefined>;
  createAnnouncement(announcement: InsertAnnouncement): Promise<Announcement>;
  updateAnnouncement(id: string, updates: Partial<InsertAnnouncement>): Promise<Announcement | undefined>;
  deleteAnnouncement(id: string): Promise<boolean>;

  // Pickup zone methods
  getPickupZones(): Promise<PickupZone[]>;
  getActivePickupZones(): Promise<PickupZone[]>;
  getPickupZone(id: string): Promise<PickupZone | undefined>;
  createPickupZone(zone: InsertPickupZone): Promise<PickupZone>;
  updatePickupZone(id: string, updates: Partial<Omit<PickupZone, 'id' | 'createdAt'>>): Promise<PickupZone | undefined>;
  deletePickupZone(id: string): Promise<boolean>;

  // System settings methods
  getSystemSettings(): Promise<SystemSetting[]>;
  getSystemSettingsByCategory(category: string): Promise<SystemSetting[]>;
  getSystemSetting(key: string): Promise<SystemSetting | undefined>;
  createSystemSetting(setting: InsertSystemSetting): Promise<SystemSetting>;
  updateSystemSetting(key: string, value: string, updatedBy: string): Promise<SystemSetting | undefined>;
  deleteSystemSetting(key: string): Promise<boolean>;

  // School customization methods
  getSchoolCustomization(): Promise<SchoolCustomization | undefined>;
  updateSchoolCustomization(updates: Partial<InsertSchoolCustomization>, updatedBy: string): Promise<SchoolCustomization>;
  createSchoolCustomization(customization: InsertSchoolCustomization): Promise<SchoolCustomization>;

  // School management methods
  getAllSchools(countyId?: string): Promise<School[]>;
  getSchool(id: string): Promise<School | undefined>;
  createSchool(school: InsertSchool): Promise<School>;
  updateSchool(id: string, updates: Partial<InsertSchool>): Promise<School | undefined>;
  deleteSchool(id: string): Promise<boolean>;
  getAdminsBySchool(schoolId: string): Promise<Admin[]>;
  getTeachersBySchool(schoolId: string): Promise<Teacher[]>;

  // County management methods
  getAllCounties(): Promise<County[]>;
  getCounty(id: string): Promise<County | undefined>;
  createCounty(county: InsertCounty): Promise<County>;
  updateCounty(id: string, updates: Partial<InsertCounty>): Promise<County | undefined>;
  deleteCounty(id: string): Promise<boolean>;
  getSchoolsByCounty(countyId: string): Promise<School[]>;
}

export class PostgresStorage implements IStorage {
  private pool: Pool;
  private db: NodePgDatabase<typeof dbSchema>;

  public verificationSessions = new Map<string, any>();

  constructor(connectionString: string) {
    this.pool = new Pool({ connectionString });
    this.db = drizzle(this.pool, { schema: dbSchema });

    void this.ensureDefaultGeofence().catch((error) => {
      console.error("[storage] Failed to ensure default geofence", error);
    });
  }

  async getParent(id: string): Promise<Parent | undefined> {
    const [parent] = await this.db
      .select()
      .from(schema.parents)
      .where(eq(schema.parents.id, id));
    return parent;
  }

  async getParentByEmail(email: string): Promise<Parent | undefined> {
    const [parent] = await this.db
      .select()
      .from(schema.parents)
      .where(eq(schema.parents.email, email));
    return parent;
  }

  async getParentByActivationToken(token: string): Promise<Parent | undefined> {
    const [parent] = await this.db
      .select()
      .from(schema.parents)
      .where(eq(schema.parents.activationToken, token));
    return parent;
  }

  async createParent(insertParent: InsertParent): Promise<Parent> {
    const [parent] = await this.db
      .insert(schema.parents)
      .values({
        ...insertParent,
        role: "parent",
      })
      .returning();

    return parent;
  }

  async updateParent(id: string, updates: Partial<InsertParent>): Promise<Parent | undefined> {
    const [parent] = await this.db
      .update(schema.parents)
      .set(updates)
      .where(eq(schema.parents.id, id))
      .returning();
    return parent;
  }

  async deleteParent(id: string): Promise<boolean> {
    // Check if parent has any children
    const children = await this.db
      .select()
      .from(schema.children)
      .where(eq(schema.children.parentId, id));

    if (children.length > 0) {
      throw new Error("Cannot delete parent with existing children. Please delete or transfer children first.");
    }

    const result = await this.db
      .delete(schema.parents)
      .where(eq(schema.parents.id, id));

    return result.rowCount !== null && result.rowCount > 0;
  }

  async transferParentToSchool(parentId: string, newSchoolId: string): Promise<boolean> {
    // Verify the parent exists
    const parent = await this.getParent(parentId);
    if (!parent) {
      throw new Error("Parent not found");
    }

    // Verify the school exists
    const school = await this.getSchool(newSchoolId);
    if (!school) {
      throw new Error("School not found");
    }

    // Transfer all children to the new school
    const result = await this.db
      .update(schema.children)
      .set({ schoolId: newSchoolId })
      .where(eq(schema.children.parentId, parentId));

    return result.rowCount !== null && result.rowCount >= 0;
  }

  async getAllParentsWithChildren(): Promise<Array<Parent & { children: Child[] }>> {
    const parents = await this.db
      .select()
      .from(schema.parents);

    const parentsWithChildren = await Promise.all(
      parents.map(async (parent) => {
        const children = await this.getChildrenByParent(parent.id);
        return {
          ...parent,
          children,
        };
      })
    );

    return parentsWithChildren;
  }

  async getTeacher(id: string): Promise<Teacher | undefined> {
    const [teacher] = await this.db
      .select()
      .from(schema.teachers)
      .where(eq(schema.teachers.id, id));
    return teacher;
  }

  async getTeacherByEmail(email: string): Promise<Teacher | undefined> {
    const [teacher] = await this.db
      .select()
      .from(schema.teachers)
      .where(eq(schema.teachers.email, email));
    return teacher;
  }

  async getTeacherByActivationToken(token: string): Promise<Teacher | undefined> {
    const [teacher] = await this.db
      .select()
      .from(schema.teachers)
      .where(eq(schema.teachers.activationToken, token));
    return teacher;
  }

  async getAllTeachers(): Promise<Teacher[]> {
    return await this.db
      .select()
      .from(schema.teachers);
  }

  async updateTeacher(id: string, updates: Partial<InsertTeacher>): Promise<Teacher | undefined> {
    const [teacher] = await this.db
      .update(schema.teachers)
      .set(updates)
      .where(eq(schema.teachers.id, id))
      .returning();
    return teacher;
  }

  async deleteTeacher(id: string): Promise<boolean> {
    const result = await this.db
      .delete(schema.teachers)
      .where(eq(schema.teachers.id, id));
    return true;
  }

  async createTeacher(insertTeacher: InsertTeacher): Promise<Teacher> {
    console.log('[storage.createTeacher] Received insertTeacher:', JSON.stringify(insertTeacher, null, 2));
    console.log('[storage.createTeacher] schoolId value:', insertTeacher.schoolId);
    console.log('[storage.createTeacher] schoolId type:', typeof insertTeacher.schoolId);

    const [teacher] = await this.db
      .insert(schema.teachers)
      .values({
        ...insertTeacher,
        role: "teacher",
      })
      .returning();

    console.log('[storage.createTeacher] Created teacher:', JSON.stringify(teacher, null, 2));
    console.log('[storage.createTeacher] teacher.schoolId:', teacher.schoolId);

    return teacher;
  }

  async updateTeacher(id: string, updates: Partial<InsertTeacher>): Promise<Teacher | undefined> {
    const [teacher] = await this.db
      .update(schema.teachers)
      .set(updates)
      .where(eq(schema.teachers.id, id))
      .returning();
    return teacher;
  }

  async deleteTeacher(id: string): Promise<boolean> {
    const deleted = await this.db
      .delete(schema.teachers)
      .where(eq(schema.teachers.id, id))
      .returning({ id: schema.teachers.id });
    return deleted.length > 0;
  }

  async getChild(id: string): Promise<Child | undefined> {
    const [child] = await this.db
      .select()
      .from(schema.children)
      .where(eq(schema.children.id, id));
    return child;
  }

  async getChildrenByParent(parentId: string): Promise<Child[]> {
    return this.db
      .select()
      .from(schema.children)
      .where(eq(schema.children.parentId, parentId));
  }

  async getChildByNameAndParent(name: string, parentId: string): Promise<Child | undefined> {
    const [child] = await this.db
      .select()
      .from(schema.children)
      .where(
        and(
          eq(schema.children.name, name),
          eq(schema.children.parentId, parentId)
        )
      );
    return child;
  }

  async getAllChildren(): Promise<Child[]> {
    return this.db.select().from(schema.children);
  }

  async createChild(insertChild: InsertChild): Promise<Child> {
    const [child] = await this.db
      .insert(schema.children)
      .values(insertChild)
      .returning();
    return child;
  }

  async deleteChild(id: string): Promise<boolean> {
    const result = await this.db
      .delete(schema.children)
      .where(eq(schema.children.id, id));
    return result.rowCount !== null && result.rowCount > 0;
  }

  async getCheckInEvent(id: string): Promise<CheckInEvent | undefined> {
    const [event] = await this.db
      .select()
      .from(schema.checkInEvents)
      .where(eq(schema.checkInEvents.id, id));
    return event;
  }

  async getActiveCheckIns(): Promise<CheckInEvent[]> {
    return this.db
      .select()
      .from(schema.checkInEvents)
      .where(eq(schema.checkInEvents.status, "checked_in"));
  }

  async getAllCheckInEvents(): Promise<CheckInEvent[]> {
    return this.db
      .select()
      .from(schema.checkInEvents);
  }

  async getActiveCheckInByChild(childId: string): Promise<CheckInEvent | undefined> {
    const [event] = await this.db
      .select()
      .from(schema.checkInEvents)
      .where(
        and(
          eq(schema.checkInEvents.childId, childId),
          eq(schema.checkInEvents.status, "checked_in"),
        ),
      );
    return event;
  }

  async getActiveCheckInsWithChildren(): Promise<Array<CheckInEvent & { child: Child }>> {
    const rows = await this.db
      .select({
        event: schema.checkInEvents,
        child: schema.children,
      })
      .from(schema.checkInEvents)
      .innerJoin(schema.children, eq(schema.checkInEvents.childId, schema.children.id))
      .where(eq(schema.checkInEvents.status, "checked_in"));

    return rows.map(({ event, child }) => ({ ...event, child }));
  }

  async createCheckInEvent(insertEvent: InsertCheckInEvent): Promise<CheckInEvent> {
    return this.db.transaction(async (tx) => {
      const [child] = await tx
        .select()
        .from(schema.children)
        .where(eq(schema.children.id, insertEvent.childId));

      if (!child) {
        throw new Error("Child not found");
      }

      if (child.parentId !== insertEvent.parentId) {
        throw new Error("Child does not belong to this parent");
      }

      const [existing] = await tx
        .select()
        .from(schema.checkInEvents)
        .where(
          and(
            eq(schema.checkInEvents.childId, insertEvent.childId),
            eq(schema.checkInEvents.status, "checked_in"),
          ),
        );

      if (existing) {
        return existing;
      }

      const now = new Date();

      const [event] = await tx
        .insert(schema.checkInEvents)
        .values({
          ...insertEvent,
          status: "checked_in",
          checkedInAt: now,
          dismissedAt: null,
          checkedInBy: insertEvent.checkedInBy ?? "parent",
          checkedInByName: insertEvent.checkedInByName ?? null,
          authorizedPickupPersonId: insertEvent.authorizedPickupPersonId ?? null,
          waitTimeMinutes: null,
          dayOfWeek: now.toLocaleDateString("en-US", { weekday: "long" }),
          hourOfDay: now.getHours().toString(),
        })
        .returning();

      return event;
    });
  }

  async dismissCheckInEvent(id: string): Promise<CheckInEvent | undefined> {
    return this.db.transaction(async (tx) => {
      const [event] = await tx
        .select()
        .from(schema.checkInEvents)
        .where(eq(schema.checkInEvents.id, id));

      if (!event) {
        return undefined;
      }

      const dismissedAt = new Date();
      const waitTimeMinutes = Math.round(
        (dismissedAt.getTime() - event.checkedInAt.getTime()) / (1000 * 60),
      );

      const [updated] = await tx
        .update(schema.checkInEvents)
        .set({
          status: "dismissed",
          dismissedAt,
          waitTimeMinutes: waitTimeMinutes.toString(),
        })
        .where(eq(schema.checkInEvents.id, id))
        .returning();

      return updated;
    });
  }

  // Authorized person account methods
  async getAuthorizedPerson(id: string): Promise<AuthorizedPerson | undefined> {
    const [person] = await this.db
      .select()
      .from(schema.authorizedPersons)
      .where(eq(schema.authorizedPersons.id, id));
    return person;
  }

  async getAuthorizedPersonByEmail(email: string): Promise<AuthorizedPerson | undefined> {
    const [person] = await this.db
      .select()
      .from(schema.authorizedPersons)
      .where(eq(schema.authorizedPersons.email, email));
    return person;
  }

  async getAuthorizedPersonByActivationToken(token: string): Promise<AuthorizedPerson | undefined> {
    const [person] = await this.db
      .select()
      .from(schema.authorizedPersons)
      .where(eq(schema.authorizedPersons.activationToken, token));
    return person;
  }

  async getAuthorizedPersonBySessionId(sessionId: string): Promise<AuthorizedPerson | undefined> {
    const session = this.verificationSessions.get(sessionId);
    if (!session || session.personType !== 'authorized_person') {
      return undefined;
    }

    const [person] = await this.db
      .select()
      .from(schema.authorizedPersons)
      .where(eq(schema.authorizedPersons.id, session.authorizedPersonId));

    return person;
  }

  async createAuthorizedPerson(insertPerson: InsertAuthorizedPerson): Promise<AuthorizedPerson> {
    const [person] = await this.db
      .insert(schema.authorizedPersons)
      .values(insertPerson)
      .returning();

    return person;
  }

  async updateAuthorizedPerson(id: string, updates: Partial<InsertAuthorizedPerson>): Promise<AuthorizedPerson | undefined> {
    const [person] = await this.db
      .update(schema.authorizedPersons)
      .set(updates)
      .where(eq(schema.authorizedPersons.id, id))
      .returning();
    return person;
  }

  async activateAuthorizedPerson(token: string): Promise<AuthorizedPerson | undefined> {
    const [person] = await this.db
      .update(schema.authorizedPersons)
      .set({
        isActive: true,
        activatedAt: new Date(),
        activationToken: null,
      })
      .where(eq(schema.authorizedPersons.activationToken, token))
      .returning();

    return person;
  }

  // Authorized pickup person methods (links persons to children)
  async getAuthorizedPickupPerson(id: string): Promise<AuthorizedPickupPerson | undefined> {
    const [person] = await this.db
      .select()
      .from(schema.authorizedPickupPersons)
      .where(eq(schema.authorizedPickupPersons.id, id));
    return person;
  }

  async getAuthorizedPickupPersonsByParent(parentId: string): Promise<AuthorizedPickupPerson[]> {
    return this.db
      .select()
      .from(schema.authorizedPickupPersons)
      .where(
        and(
          eq(schema.authorizedPickupPersons.parentId, parentId),
          eq(schema.authorizedPickupPersons.isActive, true),
        ),
      );
  }

  async createAuthorizedPickupPerson(insertPerson: InsertAuthorizedPickupPerson): Promise<AuthorizedPickupPerson> {
    const [existing] = await this.db
      .select()
      .from(schema.authorizedPickupPersons)
      .where(
        and(
          eq(schema.authorizedPickupPersons.parentId, insertPerson.parentId),
          eq(schema.authorizedPickupPersons.verificationCode, insertPerson.verificationCode),
          eq(schema.authorizedPickupPersons.isActive, true),
        ),
      );

    if (existing) {
      throw new Error("Verification code already exists for this parent");
    }

    const [person] = await this.db
      .insert(schema.authorizedPickupPersons)
      .values({
        ...insertPerson,
        isActive: true,
      })
      .returning();

    return person;
  }

  async updateAuthorizedPickupPerson(id: string, isActive: boolean): Promise<AuthorizedPickupPerson | undefined> {
    const [person] = await this.db
      .update(schema.authorizedPickupPersons)
      .set({ isActive })
      .where(eq(schema.authorizedPickupPersons.id, id))
      .returning();

    return person;
  }

  async deleteAuthorizedPickupPerson(id: string): Promise<boolean> {
    const deleted = await this.db
      .delete(schema.authorizedPickupPersons)
      .where(eq(schema.authorizedPickupPersons.id, id))
      .returning({ id: schema.authorizedPickupPersons.id });

    return deleted.length > 0;
  }

  async getAuthorizedPickupsForPerson(personId: string): Promise<Array<AuthorizedPickupPerson & { child: Child; parent: Parent }>> {
    const rows = await this.db
      .select({
        pickup: schema.authorizedPickupPersons,
        child: schema.children,
        parent: schema.parents,
      })
      .from(schema.authorizedPickupPersons)
      .innerJoin(schema.children, eq(schema.authorizedPickupPersons.childId, schema.children.id))
      .innerJoin(schema.parents, eq(schema.authorizedPickupPersons.parentId, schema.parents.id))
      .where(
        and(
          eq(schema.authorizedPickupPersons.authorizedPersonId, personId),
          eq(schema.authorizedPickupPersons.isActive, true),
        ),
      );

    return rows.map(({ pickup, child, parent }) => ({ ...pickup, child, parent }));
  }

  async getAuthorizedPickupsForChild(childId: string): Promise<Array<AuthorizedPickupPerson & { authorizedPerson: AuthorizedPerson }>> {
    const rows = await this.db
      .select({
        pickup: schema.authorizedPickupPersons,
        person: schema.authorizedPersons,
      })
      .from(schema.authorizedPickupPersons)
      .innerJoin(schema.authorizedPersons, eq(schema.authorizedPickupPersons.authorizedPersonId, schema.authorizedPersons.id))
      .where(
        and(
          eq(schema.authorizedPickupPersons.childId, childId),
          eq(schema.authorizedPickupPersons.isActive, true),
        ),
      );

    return rows.map(({ pickup, person }) => ({ ...pickup, authorizedPerson: person }));
  }

  async verifyPickupCode(verificationCode: string, childId: string): Promise<AuthorizedPickupPerson | undefined> {
    const now = new Date();
    const [person] = await this.db
      .select()
      .from(schema.authorizedPickupPersons)
      .where(
        and(
          eq(schema.authorizedPickupPersons.verificationCode, verificationCode),
          eq(schema.authorizedPickupPersons.childId, childId),
          eq(schema.authorizedPickupPersons.isActive, true),
          isNull(schema.authorizedPickupPersons.usedAt),
          or(
            isNull(schema.authorizedPickupPersons.expiresAt),
            gt(schema.authorizedPickupPersons.expiresAt, now)
          )
        ),
      );

    return person;
  }

  async markPickupCodeAsUsed(id: string): Promise<void> {
    await this.db
      .update(schema.authorizedPickupPersons)
      .set({ usedAt: new Date() })
      .where(eq(schema.authorizedPickupPersons.id, id));
  }

  async getAdminByEmail(email: string): Promise<Admin | undefined> {
    console.log('[getAdminByEmail] Fetching admin for email:', email);
    const [admin] = await this.db
      .select()
      .from(schema.admins)
      .where(eq(schema.admins.email, email));
    console.log('[getAdminByEmail] Raw result from database:', JSON.stringify(admin, null, 2));
    console.log('[getAdminByEmail] schoolId field:', {
      value: admin?.schoolId,
      type: typeof admin?.schoolId,
      length: admin?.schoolId?.length
    });
    return admin;
  }

  async getAdminByActivationToken(token: string): Promise<Admin | undefined> {
    const [admin] = await this.db
      .select()
      .from(schema.admins)
      .where(eq(schema.admins.activationToken, token));
    return admin;
  }

  async createAdmin(insertAdmin: InsertAdmin): Promise<Admin> {
    const [admin] = await this.db
      .insert(schema.admins)
      .values({
        ...insertAdmin,
        role: "admin",
      })
      .returning();

    return admin;
  }

  async getAdminBySessionId(sessionId: string): Promise<Admin | undefined> {
    const session = this.verificationSessions.get(sessionId);
    if (!session || session.personType !== 'admin') {
      return undefined;
    }

    const [admin] = await this.db
      .select()
      .from(schema.admins)
      .where(eq(schema.admins.id, session.adminId));

    return admin;
  }

  async getAdmin(id: string): Promise<Admin | undefined> {
    const [admin] = await this.db
      .select()
      .from(schema.admins)
      .where(eq(schema.admins.id, id));

    return admin;
  }

  async getAllAdmins(): Promise<Admin[]> {
    return await this.db
      .select()
      .from(schema.admins);
  }

  async updateAdmin(id: string, updates: Partial<InsertAdmin>): Promise<Admin | undefined> {
    const [admin] = await this.db
      .update(schema.admins)
      .set(updates)
      .where(eq(schema.admins.id, id))
      .returning();

    return admin;
  }

  async getDismissalHistory(startDate?: Date, endDate?: Date): Promise<CheckInEvent[]> {
    const events = await this.db
      .select()
      .from(schema.checkInEvents)
      .where(eq(schema.checkInEvents.status, "dismissed"));

    const filtered = events.filter((event) => {
      const referenceDate = event.dismissedAt ?? event.checkedInAt;
      if (startDate && referenceDate < startDate) {
        return false;
      }
      if (endDate && referenceDate > endDate) {
        return false;
      }
      return true;
    });

    return filtered.sort((a, b) => {
      const dateA = (a.dismissedAt ?? a.checkedInAt).getTime();
      const dateB = (b.dismissedAt ?? b.checkedInAt).getTime();
      return dateB - dateA;
    });
  }

  async getDismissalAnalytics(): Promise<{
    totalDismissals: number;
    averageWaitTime: number;
    dailyStats: Array<{ date: string; count: number; avgWaitTime: number }>;
    hourlyDistribution: Array<{ hour: number; count: number }>;
    checkedInByStats: { parent: number; authorized_pickup: number };
  }> {
    const dismissedEvents = await this.getDismissalHistory();

    const totalDismissals = dismissedEvents.length;

    const totalWaitTime = dismissedEvents.reduce((sum, event) => {
      const waitTime = parseInt(event.waitTimeMinutes ?? "0", 10);
      return sum + (Number.isNaN(waitTime) ? 0 : waitTime);
    }, 0);

    const averageWaitTime = totalDismissals > 0 ? Math.round(totalWaitTime / totalDismissals) : 0;

    const dailyStatsRecord: Record<string, { count: number; totalWaitTime: number }> = {};
    const last30Days = new Date();
    last30Days.setDate(last30Days.getDate() - 30);

    dismissedEvents
      .filter((event) => event.checkedInAt >= last30Days)
      .forEach((event) => {
        const dateKey = event.checkedInAt.toISOString().split("T")[0];
        if (!dailyStatsRecord[dateKey]) {
          dailyStatsRecord[dateKey] = { count: 0, totalWaitTime: 0 };
        }
        dailyStatsRecord[dateKey].count += 1;
        const waitTime = parseInt(event.waitTimeMinutes ?? "0", 10);
        dailyStatsRecord[dateKey].totalWaitTime += Number.isNaN(waitTime) ? 0 : waitTime;
      });

    const dailyStats = Object.entries(dailyStatsRecord)
      .map(([date, stats]) => ({
        date,
        count: stats.count,
        avgWaitTime: stats.count > 0 ? Math.round(stats.totalWaitTime / stats.count) : 0,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));

    const hourlyDistributionMap: Record<number, number> = {};
    for (let hour = 0; hour < 24; hour++) {
      hourlyDistributionMap[hour] = 0;
    }

    dismissedEvents.forEach((event) => {
      const hour = parseInt(event.hourOfDay ?? "0", 10);
      if (!Number.isNaN(hour) && hour >= 0 && hour < 24) {
        hourlyDistributionMap[hour] += 1;
      }
    });

    const hourlyDistribution = Object.entries(hourlyDistributionMap).map(([hour, count]) => ({
      hour: Number(hour),
      count,
    }));

    const checkedInByStats = {
      parent: 0,
      authorized_pickup: 0,
    } as { parent: number; authorized_pickup: number };

    dismissedEvents.forEach((event) => {
      if (event.checkedInBy === "parent") {
        checkedInByStats.parent += 1;
      }
      if (event.checkedInBy === "authorized_pickup") {
        checkedInByStats.authorized_pickup += 1;
      }
    });

    return {
      totalDismissals,
      averageWaitTime,
      dailyStats,
      hourlyDistribution,
      checkedInByStats,
    };
  }

  async getChildren(ids: string[]): Promise<Child[]> {
    if (ids.length === 0) {
      return [];
    }

    return this.db
      .select()
      .from(schema.children)
      .where(inArray(schema.children.id, ids));
  }

  async getGeofences(): Promise<Geofence[]> {
    return this.db.select().from(schema.geofences);
  }

  async getActiveGeofences(): Promise<Geofence[]> {
    return this.db
      .select()
      .from(schema.geofences)
      .where(eq(schema.geofences.isActive, true));
  }

  async createGeofence(insertGeofence: InsertGeofence): Promise<Geofence> {
    const [geofence] = await this.db
      .insert(schema.geofences)
      .values({
        ...insertGeofence,
        type: insertGeofence.type ?? "pickup_zone",
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();

    return geofence;
  }

  async updateGeofence(id: string, updates: Partial<InsertGeofence>): Promise<Geofence | undefined> {
    const [geofence] = await this.db
      .update(schema.geofences)
      .set({
        ...updates,
        updatedAt: new Date(),
      })
      .where(eq(schema.geofences.id, id))
      .returning();

    return geofence;
  }

  async deleteGeofence(id: string): Promise<boolean> {
    const deleted = await this.db
      .delete(schema.geofences)
      .where(eq(schema.geofences.id, id))
      .returning({ id: schema.geofences.id });

    return deleted.length > 0;
  }

  async recordLocation(insertTracking: InsertLocationTracking): Promise<LocationTracking> {
    const [tracking] = await this.db
      .insert(schema.locationTracking)
      .values({
        ...insertTracking,
        timestamp: new Date(),
      })
      .returning();

    return tracking;
  }

  async getLocationHistory(sessionId: string): Promise<LocationTracking[]> {
    return this.db
      .select()
      .from(schema.locationTracking)
      .where(eq(schema.locationTracking.sessionId, sessionId))
      .orderBy(desc(schema.locationTracking.timestamp));
  }

  async getLatestLocation(sessionId: string): Promise<LocationTracking | undefined> {
    const [location] = await this.db
      .select()
      .from(schema.locationTracking)
      .where(eq(schema.locationTracking.sessionId, sessionId))
      .orderBy(desc(schema.locationTracking.timestamp))
      .limit(1);
    return location;
  }

  async recordGeofenceEvent(insertEvent: InsertGeofenceEvent): Promise<GeofenceEvent> {
    const [event] = await this.db
      .insert(schema.geofenceEvents)
      .values({
        ...insertEvent,
        timestamp: new Date(),
      })
      .returning();

    return event;
  }

  async getGeofenceEvents(sessionId: string): Promise<GeofenceEvent[]> {
    return this.db
      .select()
      .from(schema.geofenceEvents)
      .where(eq(schema.geofenceEvents.sessionId, sessionId))
      .orderBy(desc(schema.geofenceEvents.timestamp));
  }

  // Announcement methods
  async getAnnouncements(): Promise<Announcement[]> {
    return this.db
      .select()
      .from(schema.announcements)
      .orderBy(desc(schema.announcements.createdAt));
  }

  async getActiveAnnouncements(): Promise<Announcement[]> {
    const now = new Date();
    return this.db
      .select()
      .from(schema.announcements)
      .where(
        and(
          eq(schema.announcements.isActive, true),
          or(
            isNull(schema.announcements.expiresAt),
            gt(schema.announcements.expiresAt, now)
          )
        )
      )
      .orderBy(desc(schema.announcements.createdAt));
  }

  async getAnnouncement(id: string): Promise<Announcement | undefined> {
    const [announcement] = await this.db
      .select()
      .from(schema.announcements)
      .where(eq(schema.announcements.id, id));
    return announcement;
  }

  async createAnnouncement(announcement: InsertAnnouncement): Promise<Announcement> {
    const [created] = await this.db
      .insert(schema.announcements)
      .values(announcement)
      .returning();
    return created;
  }

  async updateAnnouncement(id: string, updates: Partial<InsertAnnouncement>): Promise<Announcement | undefined> {
    const [updated] = await this.db
      .update(schema.announcements)
      .set(updates)
      .where(eq(schema.announcements.id, id))
      .returning();
    return updated;
  }

  async deleteAnnouncement(id: string): Promise<boolean> {
    const result = await this.db
      .delete(schema.announcements)
      .where(eq(schema.announcements.id, id));
    return true;
  }

  // Pickup zone methods
  async getPickupZones(): Promise<PickupZone[]> {
    return await this.db
      .select()
      .from(schema.pickupZones)
      .orderBy(desc(schema.pickupZones.createdAt));
  }

  async getActivePickupZones(): Promise<PickupZone[]> {
    return await this.db
      .select()
      .from(schema.pickupZones)
      .where(eq(schema.pickupZones.isActive, true))
      .orderBy(desc(schema.pickupZones.createdAt));
  }

  async getPickupZone(id: string): Promise<PickupZone | undefined> {
    const [zone] = await this.db
      .select()
      .from(schema.pickupZones)
      .where(eq(schema.pickupZones.id, id));
    return zone;
  }

  async createPickupZone(zone: InsertPickupZone): Promise<PickupZone> {
    const [newZone] = await this.db
      .insert(schema.pickupZones)
      .values(zone)
      .returning();
    return newZone;
  }

  async updatePickupZone(id: string, updates: Partial<Omit<PickupZone, 'id' | 'createdAt'>>): Promise<PickupZone | undefined> {
    const [updated] = await this.db
      .update(schema.pickupZones)
      .set(updates)
      .where(eq(schema.pickupZones.id, id))
      .returning();
    return updated;
  }

  async deletePickupZone(id: string): Promise<boolean> {
    await this.db
      .delete(schema.pickupZones)
      .where(eq(schema.pickupZones.id, id));
    return true;
  }

  // System settings methods
  async getSystemSettings(): Promise<SystemSetting[]> {
    return await this.db
      .select()
      .from(schema.systemSettings)
      .orderBy(schema.systemSettings.category, schema.systemSettings.settingKey);
  }

  async getSystemSettingsByCategory(category: string): Promise<SystemSetting[]> {
    return await this.db
      .select()
      .from(schema.systemSettings)
      .where(eq(schema.systemSettings.category, category))
      .orderBy(schema.systemSettings.settingKey);
  }

  async getSystemSetting(key: string): Promise<SystemSetting | undefined> {
    const [setting] = await this.db
      .select()
      .from(schema.systemSettings)
      .where(eq(schema.systemSettings.settingKey, key))
      .limit(1);
    return setting;
  }

  async createSystemSetting(setting: InsertSystemSetting): Promise<SystemSetting> {
    const [newSetting] = await this.db
      .insert(schema.systemSettings)
      .values(setting)
      .returning();
    return newSetting;
  }

  async updateSystemSetting(key: string, value: string, updatedBy: string): Promise<SystemSetting | undefined> {
    const [updated] = await this.db
      .update(schema.systemSettings)
      .set({
        settingValue: value,
        updatedBy,
        updatedAt: new Date()
      })
      .where(eq(schema.systemSettings.settingKey, key))
      .returning();
    return updated;
  }

  async deleteSystemSetting(key: string): Promise<boolean> {
    await this.db
      .delete(schema.systemSettings)
      .where(eq(schema.systemSettings.settingKey, key));
    return true;
  }

  // School customization methods
  async getSchoolCustomization(): Promise<SchoolCustomization | undefined> {
    const [customization] = await this.db
      .select()
      .from(schema.schoolCustomizations)
      .limit(1);
    return customization;
  }

  async updateSchoolCustomization(updates: Partial<InsertSchoolCustomization>, updatedBy: string): Promise<SchoolCustomization> {
    // Check if customization exists
    const existing = await this.getSchoolCustomization();

    // Remove fields that shouldn't be updated
    const { id, createdAt, updatedAt, updatedBy: _, ...safeUpdates } = updates as any;

    if (existing) {
      const [updated] = await this.db
        .update(schema.schoolCustomizations)
        .set({
          ...safeUpdates,
          updatedBy,
          updatedAt: new Date(),
        })
        .where(eq(schema.schoolCustomizations.id, existing.id))
        .returning();
      return updated;
    } else {
      // Create if doesn't exist
      return this.createSchoolCustomization({ ...safeUpdates, updatedBy });
    }
  }

  async createSchoolCustomization(customization: InsertSchoolCustomization): Promise<SchoolCustomization> {
    const [created] = await this.db
      .insert(schema.schoolCustomizations)
      .values({
        ...customization,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();
    return created;
  }

  // School management methods
  async getAllSchools(countyId?: string): Promise<School[]> {
    if (countyId) {
      return await this.db
        .select()
        .from(schema.schools)
        .where(eq(schema.schools.countyId, countyId));
    }
    return await this.db.select().from(schema.schools);
  }

  async getSchool(id: string): Promise<School | undefined> {
    const [school] = await this.db
      .select()
      .from(schema.schools)
      .where(eq(schema.schools.id, id));
    return school;
  }

  async createSchool(insertSchool: InsertSchool): Promise<School> {
    // Generate slug from name if not provided
    let slug = insertSchool.slug;
    if (!slug) {
      const baseSlug = generateSlug(insertSchool.name);

      // Get existing slugs to ensure uniqueness
      const existingSchools = await this.db
        .select({ slug: schema.schools.slug })
        .from(schema.schools);
      const existingSlugs = existingSchools.map(s => s.slug);

      slug = ensureUniqueSlug(baseSlug, existingSlugs);
    }

    const [school] = await this.db
      .insert(schema.schools)
      .values({
        ...insertSchool,
        slug,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();
    return school;
  }

  async updateSchool(id: string, updates: Partial<InsertSchool>): Promise<School | undefined> {
    const [school] = await this.db
      .update(schema.schools)
      .set({
        ...updates,
        updatedAt: new Date(),
      })
      .where(eq(schema.schools.id, id))
      .returning();
    return school;
  }

  async deleteSchool(id: string): Promise<boolean> {
    const deleted = await this.db
      .delete(schema.schools)
      .where(eq(schema.schools.id, id))
      .returning({ id: schema.schools.id });
    return deleted.length > 0;
  }

  async getSchoolBySlug(slug: string): Promise<School | undefined> {
    const [school] = await this.db
      .select()
      .from(schema.schools)
      .where(eq(schema.schools.slug, slug));
    return school;
  }

  async getAdminsBySchool(schoolId: string): Promise<Admin[]> {
    return await this.db
      .select()
      .from(schema.admins)
      .where(eq(schema.admins.schoolId, schoolId));
  }

  async getTeachersBySchool(schoolId: string): Promise<Teacher[]> {
    return await this.db
      .select()
      .from(schema.teachers)
      .where(eq(schema.teachers.schoolId, schoolId));
  }

  // County management methods
  async getAllCounties(): Promise<County[]> {
    return await this.db.select().from(schema.counties);
  }

  async getCounty(id: string): Promise<County | undefined> {
    const [county] = await this.db
      .select()
      .from(schema.counties)
      .where(eq(schema.counties.id, id));
    return county;
  }

  async createCounty(insertCounty: InsertCounty): Promise<County> {
    const [county] = await this.db
      .insert(schema.counties)
      .values({
        ...insertCounty,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();
    return county;
  }

  async updateCounty(id: string, updates: Partial<InsertCounty>): Promise<County | undefined> {
    const [county] = await this.db
      .update(schema.counties)
      .set({
        ...updates,
        updatedAt: new Date(),
      })
      .where(eq(schema.counties.id, id))
      .returning();
    return county;
  }

  async deleteCounty(id: string): Promise<boolean> {
    const result = await this.db
      .delete(schema.counties)
      .where(eq(schema.counties.id, id));
    return result.rowCount !== null && result.rowCount > 0;
  }

  async getSchoolsByCounty(countyId: string): Promise<School[]> {
    return await this.db
      .select()
      .from(schema.schools)
      .where(eq(schema.schools.countyId, countyId));
  }

  // Push subscription methods
  async createPushSubscription(subscription: any): Promise<any> {
    const [newSub] = await this.db
      .insert(schema.pushSubscriptions)
      .values(subscription)
      .returning();
    return newSub;
  }

  async getPushSubscriptionsByParent(parentId: string): Promise<any[]> {
    return await this.db
      .select()
      .from(schema.pushSubscriptions)
      .where(
        and(
          eq(schema.pushSubscriptions.parentId, parentId),
          eq(schema.pushSubscriptions.isActive, true)
        )
      );
  }

  async updatePushSubscriptionLastUsed(id: string): Promise<void> {
    await this.db
      .update(schema.pushSubscriptions)
      .set({ lastUsedAt: new Date() })
      .where(eq(schema.pushSubscriptions.id, id));
  }

  async deactivatePushSubscription(id: string): Promise<void> {
    await this.db
      .update(schema.pushSubscriptions)
      .set({ isActive: false })
      .where(eq(schema.pushSubscriptions.id, id));
  }

  async deletePushSubscriptionByEndpoint(endpoint: string): Promise<void> {
    await this.db
      .delete(schema.pushSubscriptions)
      .where(eq(schema.pushSubscriptions.endpoint, endpoint));
  }

  private async ensureDefaultGeofence(): Promise<void> {
    const [existing] = await this.db
      .select({ id: schema.geofences.id })
      .from(schema.geofences)
      .where(eq(schema.geofences.id, "default-pickup-zone"));

    if (existing) {
      return;
    }

    await this.db
      .insert(schema.geofences)
      .values({
        id: "default-pickup-zone",
        name: "Main School Pickup Zone",
        type: "pickup_zone",
        centerLat: 40.7128,
        centerLng: -74.006,
        radius: 200,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .onConflictDoNothing({ target: schema.geofences.id });
  }
}

export class MemStorage implements IStorage {
  private parents: Map<string, Parent>;
  private teachers: Map<string, Teacher>;
  private children: Map<string, Child>;
  private checkInEvents: Map<string, CheckInEvent>;
  private authorizedPickupPersons: Map<string, AuthorizedPickupPerson>;
  private authorizedPersons: Map<string, AuthorizedPerson>;
  private admins: Map<string, Admin>;
  private geofences: Map<string, Geofence>;
  private locationTracking: Map<string, LocationTracking>;
  private geofenceEvents: Map<string, GeofenceEvent>;
  private announcements: Map<string, Announcement>;
  private pickupZones: Map<string, PickupZone>;
  private systemSettings: Map<string, SystemSetting>;

  // Add verification sessions storage for WebSocket authentication
  public verificationSessions = new Map<string, any>();

  constructor() {
    this.parents = new Map();
    this.teachers = new Map();
    this.children = new Map();
    this.checkInEvents = new Map();
    this.authorizedPickupPersons = new Map();
    this.authorizedPersons = new Map();
    this.admins = new Map();
    this.geofences = new Map();
    this.locationTracking = new Map();
    this.geofenceEvents = new Map();
    this.announcements = new Map();
    this.pickupZones = new Map();
    this.systemSettings = new Map();

    // Initialize default geofence for school pickup zone
    this.initializeDefaultGeofences();
  }

  // Parent methods
  async getParent(id: string): Promise<Parent | undefined> {
    return this.parents.get(id);
  }

  async getParentByEmail(email: string): Promise<Parent | undefined> {
    return Array.from(this.parents.values()).find(
      (parent) => parent.email === email,
    );
  }

  async getParentByActivationToken(token: string): Promise<Parent | undefined> {
    return Array.from(this.parents.values()).find(
      (parent) => parent.activationToken === token,
    );
  }

  async createParent(insertParent: InsertParent): Promise<Parent> {
    const id = randomUUID();
    const parent: Parent = { ...insertParent, id, role: "parent" };
    this.parents.set(id, parent);
    return parent;
  }

  async updateParent(id: string, updates: Partial<InsertParent>): Promise<Parent | undefined> {
    const parent = this.parents.get(id);
    if (!parent) return undefined;
    const updated = { ...parent, ...updates };
    this.parents.set(id, updated);
    return updated;
  }

  async deleteParent(id: string): Promise<boolean> {
    // Check if parent has any children
    const children = Array.from(this.children.values()).filter(
      (child) => child.parentId === id
    );

    if (children.length > 0) {
      throw new Error("Cannot delete parent with existing children. Please delete or transfer children first.");
    }

    return this.parents.delete(id);
  }

  async transferParentToSchool(parentId: string, newSchoolId: string): Promise<boolean> {
    // Verify the parent exists
    const parent = await this.getParent(parentId);
    if (!parent) {
      throw new Error("Parent not found");
    }

    // Verify the school exists
    const school = await this.getSchool(newSchoolId);
    if (!school) {
      throw new Error("School not found");
    }

    // Transfer all children to the new school
    const children = Array.from(this.children.values()).filter(
      (child) => child.parentId === parentId
    );

    for (const child of children) {
      const updated = { ...child, schoolId: newSchoolId };
      this.children.set(child.id, updated);
    }

    return true;
  }

  async getAllParentsWithChildren(): Promise<Array<Parent & { children: Child[] }>> {
    const parents = Array.from(this.parents.values());

    const parentsWithChildren = await Promise.all(
      parents.map(async (parent) => {
        const children = await this.getChildrenByParent(parent.id);
        return {
          ...parent,
          children,
        };
      })
    );

    return parentsWithChildren;
  }

  // Teacher methods
  async getTeacher(id: string): Promise<Teacher | undefined> {
    return this.teachers.get(id);
  }

  async getTeacherByEmail(email: string): Promise<Teacher | undefined> {
    return Array.from(this.teachers.values()).find(
      (teacher) => teacher.email === email,
    );
  }

  async getTeacherByActivationToken(token: string): Promise<Teacher | undefined> {
    return Array.from(this.teachers.values()).find(
      (teacher) => teacher.activationToken === token,
    );
  }

  async getAllTeachers(): Promise<Teacher[]> {
    return Array.from(this.teachers.values());
  }

  async createTeacher(insertTeacher: InsertTeacher): Promise<Teacher> {
    const id = randomUUID();
    const teacher: Teacher = { ...insertTeacher, id, role: "teacher" };
    this.teachers.set(id, teacher);
    return teacher;
  }

  async updateTeacher(id: string, updates: Partial<InsertTeacher>): Promise<Teacher | undefined> {
    const teacher = this.teachers.get(id);
    if (!teacher) return undefined;
    const updated = { ...teacher, ...updates };
    this.teachers.set(id, updated);
    return updated;
  }

  async deleteTeacher(id: string): Promise<boolean> {
    return this.teachers.delete(id);
  }

  // Child methods
  async getChild(id: string): Promise<Child | undefined> {
    return this.children.get(id);
  }

  async getChildrenByParent(parentId: string): Promise<Child[]> {
    return Array.from(this.children.values()).filter(
      (child) => child.parentId === parentId,
    );
  }

  async getChildByNameAndParent(name: string, parentId: string): Promise<Child | undefined> {
    return Array.from(this.children.values()).find(
      (child) => child.name === name && child.parentId === parentId,
    );
  }

  async getAllChildren(): Promise<Child[]> {
    return Array.from(this.children.values());
  }

  async createChild(insertChild: InsertChild): Promise<Child> {
    const id = randomUUID();
    const child: Child = { ...insertChild, id };
    this.children.set(id, child);
    return child;
  }

  async deleteChild(id: string): Promise<boolean> {
    return this.children.delete(id);
  }

  // Check-in event methods
  async getCheckInEvent(id: string): Promise<CheckInEvent | undefined> {
    return this.checkInEvents.get(id);
  }

  async getActiveCheckIns(): Promise<CheckInEvent[]> {
    return Array.from(this.checkInEvents.values()).filter(
      (event) => event.status === "checked_in",
    );
  }

  async getAllCheckInEvents(): Promise<CheckInEvent[]> {
    return Array.from(this.checkInEvents.values());
  }

  async getActiveCheckInByChild(childId: string): Promise<CheckInEvent | undefined> {
    return Array.from(this.checkInEvents.values()).find(
      (event) => event.childId === childId && event.status === "checked_in",
    );
  }

  async getActiveCheckInsWithChildren(): Promise<Array<CheckInEvent & { child: Child }>> {
    const activeEvents = await this.getActiveCheckIns();
    const result = [];
    
    for (const event of activeEvents) {
      const child = await this.getChild(event.childId);
      if (child) {
        result.push({ ...event, child });
      }
    }
    
    return result;
  }

  async createCheckInEvent(insertEvent: InsertCheckInEvent): Promise<CheckInEvent> {
    // Verify child exists and belongs to parent
    const child = await this.getChild(insertEvent.childId);
    if (!child) {
      throw new Error("Child not found");
    }
    
    if (child.parentId !== insertEvent.parentId) {
      throw new Error("Child does not belong to this parent");
    }
    
    // Check for existing active check-in (idempotency)
    const existingCheckIn = await this.getActiveCheckInByChild(insertEvent.childId);
    if (existingCheckIn) {
      return existingCheckIn; // Return existing instead of creating duplicate
    }
    
    const id = randomUUID();
    const now = new Date();
    const event: CheckInEvent = { 
      ...insertEvent, 
      id, 
      status: "checked_in",
      checkedInAt: now,
      dismissedAt: null,
      // Set analytics fields with defaults
      checkedInBy: insertEvent.checkedInBy || "parent",
      checkedInByName: insertEvent.checkedInByName || null,
      authorizedPickupPersonId: insertEvent.authorizedPickupPersonId || null,
      waitTimeMinutes: null,
      dayOfWeek: now.toLocaleDateString('en-US', { weekday: 'long' }),
      hourOfDay: now.getHours().toString()
    };
    this.checkInEvents.set(id, event);
    return event;
  }

  // Helper methods
  async getChildren(ids: string[]): Promise<Child[]> {
    return ids.map(id => this.children.get(id)).filter((child): child is Child => child !== undefined);
  }

  async dismissCheckInEvent(id: string): Promise<CheckInEvent | undefined> {
    const event = this.checkInEvents.get(id);
    if (event) {
      const dismissedAt = new Date();
      const waitTimeMinutes = Math.round((dismissedAt.getTime() - event.checkedInAt.getTime()) / (1000 * 60));

      const updatedEvent: CheckInEvent = {
        ...event,
        status: "dismissed",
        dismissedAt,
        waitTimeMinutes: waitTimeMinutes.toString()
      };
      this.checkInEvents.set(id, updatedEvent);
      return updatedEvent;
    }
    return undefined;
  }

  // Authorized person account methods
  async getAuthorizedPerson(id: string): Promise<AuthorizedPerson | undefined> {
    return this.authorizedPersons.get(id);
  }

  async getAuthorizedPersonByEmail(email: string): Promise<AuthorizedPerson | undefined> {
    return Array.from(this.authorizedPersons.values()).find(
      (person) => person.email === email
    );
  }

  async getAuthorizedPersonByActivationToken(token: string): Promise<AuthorizedPerson | undefined> {
    return Array.from(this.authorizedPersons.values()).find(
      (person) => person.activationToken === token
    );
  }

  async getAuthorizedPersonBySessionId(sessionId: string): Promise<AuthorizedPerson | undefined> {
    const session = this.verificationSessions.get(sessionId);
    if (!session || session.personType !== 'authorized_person') {
      return undefined;
    }
    return this.authorizedPersons.get(session.authorizedPersonId);
  }

  async createAuthorizedPerson(insertPerson: InsertAuthorizedPerson): Promise<AuthorizedPerson> {
    const id = randomUUID();
    const person: AuthorizedPerson = {
      ...insertPerson,
      id,
      isActive: false,
      activatedAt: null,
      createdAt: new Date(),
    };
    this.authorizedPersons.set(id, person);
    return person;
  }

  async updateAuthorizedPerson(id: string, updates: Partial<InsertAuthorizedPerson>): Promise<AuthorizedPerson | undefined> {
    const person = this.authorizedPersons.get(id);
    if (!person) return undefined;

    const updatedPerson = { ...person, ...updates };
    this.authorizedPersons.set(id, updatedPerson);
    return updatedPerson;
  }

  async activateAuthorizedPerson(token: string): Promise<AuthorizedPerson | undefined> {
    const person = Array.from(this.authorizedPersons.values()).find(
      (p) => p.activationToken === token
    );

    if (!person) return undefined;

    const updatedPerson: AuthorizedPerson = {
      ...person,
      isActive: true,
      activatedAt: new Date(),
      activationToken: null,
    };
    this.authorizedPersons.set(person.id, updatedPerson);
    return updatedPerson;
  }

  // Authorized pickup person methods (links persons to children)
  async getAuthorizedPickupPerson(id: string): Promise<AuthorizedPickupPerson | undefined> {
    return this.authorizedPickupPersons.get(id);
  }

  async getAuthorizedPickupPersonsByParent(parentId: string): Promise<AuthorizedPickupPerson[]> {
    return Array.from(this.authorizedPickupPersons.values()).filter(
      (person) => person.parentId === parentId && person.isActive === true
    );
  }

  async createAuthorizedPickupPerson(insertPerson: InsertAuthorizedPickupPerson): Promise<AuthorizedPickupPerson> {
    // Check for duplicate verification codes for this parent
    const existingCode = Array.from(this.authorizedPickupPersons.values()).find(
      (person) => person.parentId === insertPerson.parentId && 
                  person.verificationCode === insertPerson.verificationCode &&
                  person.isActive === true
    );
    
    if (existingCode) {
      throw new Error("Verification code already exists for this parent");
    }

    const id = randomUUID();
    const person: AuthorizedPickupPerson = { 
      ...insertPerson, 
      id, 
      isActive: true,
      createdAt: new Date()
    };
    this.authorizedPickupPersons.set(id, person);
    return person;
  }

  async updateAuthorizedPickupPerson(id: string, isActive: boolean): Promise<AuthorizedPickupPerson | undefined> {
    const person = this.authorizedPickupPersons.get(id);
    if (person) {
      const updatedPerson: AuthorizedPickupPerson = {
        ...person,
        isActive: isActive
      };
      this.authorizedPickupPersons.set(id, updatedPerson);
      return updatedPerson;
    }
    return undefined;
  }

  async deleteAuthorizedPickupPerson(id: string): Promise<boolean> {
    return this.authorizedPickupPersons.delete(id);
  }

  async getAuthorizedPickupsForPerson(personId: string): Promise<Array<AuthorizedPickupPerson & { child: Child; parent: Parent }>> {
    const result = [];

    for (const pickup of Array.from(this.authorizedPickupPersons.values())) {
      if (pickup.authorizedPersonId === personId && pickup.isActive) {
        const child = pickup.childId ? await this.getChild(pickup.childId) : undefined;
        const parent = await this.getParent(pickup.parentId);

        if (child && parent) {
          result.push({ ...pickup, child, parent });
        }
      }
    }

    return result;
  }

  async getAuthorizedPickupsForChild(childId: string): Promise<Array<AuthorizedPickupPerson & { authorizedPerson: AuthorizedPerson }>> {
    const result = [];

    for (const pickup of Array.from(this.authorizedPickupPersons.values())) {
      if (pickup.childId === childId && pickup.isActive && pickup.authorizedPersonId) {
        const authorizedPerson = await this.getAuthorizedPerson(pickup.authorizedPersonId);

        if (authorizedPerson) {
          result.push({ ...pickup, authorizedPerson });
        }
      }
    }

    return result;
  }

  async verifyPickupCode(verificationCode: string, childId: string): Promise<AuthorizedPickupPerson | undefined> {
    const now = new Date();

    return Array.from(this.authorizedPickupPersons.values()).find(
      (person) => person.verificationCode === verificationCode &&
                  person.childId === childId &&
                  person.isActive === true &&
                  !person.usedAt &&
                  (!person.expiresAt || new Date(person.expiresAt) > now)
    );
  }

  async markPickupCodeAsUsed(id: string): Promise<void> {
    const person = this.authorizedPickupPersons.get(id);
    if (person) {
      const updated = { ...person, usedAt: new Date() };
      this.authorizedPickupPersons.set(id, updated);
    }
  }

  // Admin methods
  async getAdminByEmail(email: string): Promise<Admin | undefined> {
    return Array.from(this.admins.values()).find(
      (admin) => admin.email === email
    );
  }

  async getAdminByActivationToken(token: string): Promise<Admin | undefined> {
    return Array.from(this.admins.values()).find(
      (admin) => admin.activationToken === token
    );
  }

  async createAdmin(insertAdmin: InsertAdmin): Promise<Admin> {
    const id = randomUUID();
    const admin: Admin = {
      ...insertAdmin,
      id,
      role: "admin",
      isSuperAdmin: insertAdmin.isSuperAdmin ?? false,
      createdAt: new Date()
    };
    this.admins.set(id, admin);
    return admin;
  }

  async getAdminBySessionId(sessionId: string): Promise<Admin | undefined> {
    const session = this.verificationSessions.get(sessionId);
    if (!session || session.personType !== 'admin') {
      return undefined;
    }
    return this.admins.get(session.adminId);
  }

  async getAdmin(id: string): Promise<Admin | undefined> {
    return this.admins.get(id);
  }

  async getAllAdmins(): Promise<Admin[]> {
    return Array.from(this.admins.values());
  }

  async updateAdmin(id: string, updates: Partial<InsertAdmin>): Promise<Admin | undefined> {
    const admin = this.admins.get(id);
    if (!admin) return undefined;

    const updatedAdmin = { ...admin, ...updates };
    this.admins.set(id, updatedAdmin);
    return updatedAdmin;
  }

  // Analytics methods
  async getDismissalHistory(startDate?: Date, endDate?: Date): Promise<CheckInEvent[]> {
    const events = Array.from(this.checkInEvents.values())
      .filter(event => event.status === "dismissed")
      .sort((a, b) => {
        const dateA = a.dismissedAt ? new Date(a.dismissedAt).getTime() : new Date(a.checkedInAt).getTime();
        const dateB = b.dismissedAt ? new Date(b.dismissedAt).getTime() : new Date(b.checkedInAt).getTime();
        return dateB - dateA;
      });

    if (!startDate && !endDate) {
      return events;
    }

    return events.filter(event => {
      // Use dismissedAt if available, fallback to checkedInAt
      const eventDate = event.dismissedAt ? new Date(event.dismissedAt) : new Date(event.checkedInAt);
      if (startDate && eventDate < startDate) return false;
      if (endDate && eventDate > endDate) return false;
      return true;
    });
  }

  async getDismissalAnalytics(): Promise<{
    totalDismissals: number;
    averageWaitTime: number;
    dailyStats: Array<{ date: string; count: number; avgWaitTime: number }>;
    hourlyDistribution: Array<{ hour: number; count: number }>;
    checkedInByStats: { parent: number; authorized_pickup: number };
  }> {
    const dismissedEvents = Array.from(this.checkInEvents.values())
      .filter(event => event.status === "dismissed" && event.waitTimeMinutes);

    const totalDismissals = dismissedEvents.length;
    
    // Calculate average wait time (ensure numeric parsing)
    const totalWaitTime = dismissedEvents.reduce((sum, event) => {
      const waitTime = parseInt(event.waitTimeMinutes || "0", 10);
      return sum + (isNaN(waitTime) ? 0 : waitTime);
    }, 0);
    const averageWaitTime = totalDismissals > 0 ? Math.round(totalWaitTime / totalDismissals) : 0;

    // Daily stats - last 30 days
    const dailyStats: { [key: string]: { count: number; totalWaitTime: number } } = {};
    const last30Days = new Date();
    last30Days.setDate(last30Days.getDate() - 30);

    dismissedEvents
      .filter(event => new Date(event.checkedInAt) >= last30Days)
      .forEach(event => {
        const dateKey = new Date(event.checkedInAt).toISOString().split('T')[0];
        if (!dailyStats[dateKey]) {
          dailyStats[dateKey] = { count: 0, totalWaitTime: 0 };
        }
        dailyStats[dateKey].count++;
        const waitTime = parseInt(event.waitTimeMinutes || "0", 10);
        dailyStats[dateKey].totalWaitTime += isNaN(waitTime) ? 0 : waitTime;
      });

    const dailyStatsArray = Object.entries(dailyStats).map(([date, stats]) => ({
      date,
      count: stats.count,
      avgWaitTime: stats.count > 0 ? Math.round(stats.totalWaitTime / stats.count) : 0
    })).sort((a, b) => a.date.localeCompare(b.date));

    // Hourly distribution
    const hourlyDistribution: { [key: number]: number } = {};
    for (let i = 0; i < 24; i++) {
      hourlyDistribution[i] = 0;
    }

    dismissedEvents.forEach(event => {
      const hour = parseInt(event.hourOfDay || "0");
      hourlyDistribution[hour]++;
    });

    const hourlyDistributionArray = Object.entries(hourlyDistribution).map(([hour, count]) => ({
      hour: parseInt(hour),
      count
    }));

    // Checked in by stats
    const checkedInByStats = {
      parent: 0,
      authorized_pickup: 0
    };

    dismissedEvents.forEach(event => {
      if (event.checkedInBy === "parent") {
        checkedInByStats.parent++;
      } else if (event.checkedInBy === "authorized_pickup") {
        checkedInByStats.authorized_pickup++;
      }
    });

    return {
      totalDismissals,
      averageWaitTime,
      dailyStats: dailyStatsArray,
      hourlyDistribution: hourlyDistributionArray,
      checkedInByStats
    };
  }
  
  private async initializeDefaultGeofences(): Promise<void> {
    // Create a default school pickup zone geofence
    const defaultGeofence: Geofence = {
      id: "default-pickup-zone",
      name: "Main School Pickup Zone",
      type: "pickup_zone",
      centerLat: 40.7128, // Default to NYC coordinates - should be configured by admin
      centerLng: -74.0060,
      radius: 200, // 200 meter radius
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    
    this.geofences.set(defaultGeofence.id, defaultGeofence);
  }
  
  // Geofence methods
  async getGeofences(): Promise<Geofence[]> {
    return Array.from(this.geofences.values());
  }
  
  async getActiveGeofences(): Promise<Geofence[]> {
    return Array.from(this.geofences.values()).filter(g => g.isActive);
  }
  
  async createGeofence(insertGeofence: InsertGeofence): Promise<Geofence> {
    const id = randomUUID();
    const geofence: Geofence = {
      ...insertGeofence,
      id,
      type: insertGeofence.type || "pickup_zone",
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    this.geofences.set(id, geofence);
    return geofence;
  }
  
  async updateGeofence(id: string, updates: Partial<InsertGeofence>): Promise<Geofence | undefined> {
    const geofence = this.geofences.get(id);
    if (geofence) {
      const updatedGeofence: Geofence = {
        ...geofence,
        ...updates,
        updatedAt: new Date()
      };
      this.geofences.set(id, updatedGeofence);
      return updatedGeofence;
    }
    return undefined;
  }
  
  async deleteGeofence(id: string): Promise<boolean> {
    return this.geofences.delete(id);
  }
  
  // Location tracking methods
  async recordLocation(insertTracking: InsertLocationTracking): Promise<LocationTracking> {
    const id = randomUUID();
    const tracking: LocationTracking = {
      ...insertTracking,
      id,
      accuracy: insertTracking.accuracy || null,
      isInGeofence: insertTracking.isInGeofence || false,
      geofenceId: insertTracking.geofenceId || null,
      timestamp: new Date()
    };
    this.locationTracking.set(id, tracking);
    return tracking;
  }
  
  async getLocationHistory(sessionId: string): Promise<LocationTracking[]> {
    return Array.from(this.locationTracking.values())
      .filter(location => location.sessionId === sessionId)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }
  
  async getLatestLocation(sessionId: string): Promise<LocationTracking | undefined> {
    const history = await this.getLocationHistory(sessionId);
    return history[0]; // First item is most recent due to sorting
  }
  
  // Geofence event methods
  async recordGeofenceEvent(insertEvent: InsertGeofenceEvent): Promise<GeofenceEvent> {
    const id = randomUUID();
    const event: GeofenceEvent = {
      ...insertEvent,
      id,
      timestamp: new Date()
    };
    this.geofenceEvents.set(id, event);
    return event;
  }
  
  async getGeofenceEvents(sessionId: string): Promise<GeofenceEvent[]> {
    return Array.from(this.geofenceEvents.values())
      .filter(event => event.sessionId === sessionId)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }

  // Announcement methods
  async getAnnouncements(): Promise<Announcement[]> {
    return Array.from(this.announcements.values())
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async getActiveAnnouncements(): Promise<Announcement[]> {
    const now = new Date();
    return Array.from(this.announcements.values())
      .filter(ann => ann.isActive && (!ann.expiresAt || new Date(ann.expiresAt) > now))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async getAnnouncement(id: string): Promise<Announcement | undefined> {
    return this.announcements.get(id);
  }

  async createAnnouncement(announcement: InsertAnnouncement): Promise<Announcement> {
    const id = randomUUID();
    const created: Announcement = {
      ...announcement,
      id,
      createdAt: new Date(),
      isActive: announcement.isActive ?? true,
      expiresAt: announcement.expiresAt ?? null,
    };
    this.announcements.set(id, created);
    return created;
  }

  async updateAnnouncement(id: string, updates: Partial<InsertAnnouncement>): Promise<Announcement | undefined> {
    const existing = this.announcements.get(id);
    if (!existing) return undefined;

    const updated: Announcement = {
      ...existing,
      ...updates,
    };
    this.announcements.set(id, updated);
    return updated;
  }

  async deleteAnnouncement(id: string): Promise<boolean> {
    return this.announcements.delete(id);
  }

  // Pickup zone methods
  async getPickupZones(): Promise<PickupZone[]> {
    return Array.from(this.pickupZones.values())
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async getActivePickupZones(): Promise<PickupZone[]> {
    return Array.from(this.pickupZones.values())
      .filter(zone => zone.isActive)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async getPickupZone(id: string): Promise<PickupZone | undefined> {
    return this.pickupZones.get(id);
  }

  async createPickupZone(zone: InsertPickupZone): Promise<PickupZone> {
    const newZone: PickupZone = {
      id: randomUUID(),
      ...zone,
      isActive: true,
      createdAt: new Date(),
    };
    this.pickupZones.set(newZone.id, newZone);
    return newZone;
  }

  async updatePickupZone(id: string, updates: Partial<Omit<PickupZone, 'id' | 'createdAt'>>): Promise<PickupZone | undefined> {
    const existing = this.pickupZones.get(id);
    if (!existing) return undefined;

    const updated = { ...existing, ...updates };
    this.pickupZones.set(id, updated);
    return updated;
  }

  async deletePickupZone(id: string): Promise<boolean> {
    return this.pickupZones.delete(id);
  }

  // System settings methods
  async getSystemSettings(): Promise<SystemSetting[]> {
    return Array.from(this.systemSettings.values()).sort((a, b) => {
      if (a.category !== b.category) {
        return a.category.localeCompare(b.category);
      }
      return a.settingKey.localeCompare(b.settingKey);
    });
  }

  async getSystemSettingsByCategory(category: string): Promise<SystemSetting[]> {
    return Array.from(this.systemSettings.values())
      .filter(setting => setting.category === category)
      .sort((a, b) => a.settingKey.localeCompare(b.settingKey));
  }

  async getSystemSetting(key: string): Promise<SystemSetting | undefined> {
    return this.systemSettings.get(key);
  }

  async createSystemSetting(setting: InsertSystemSetting): Promise<SystemSetting> {
    const newSetting: SystemSetting = {
      id: randomUUID(),
      ...setting,
      updatedAt: new Date(),
      createdAt: new Date(),
    };
    this.systemSettings.set(newSetting.settingKey, newSetting);
    return newSetting;
  }

  async updateSystemSetting(key: string, value: string, updatedBy: string): Promise<SystemSetting | undefined> {
    const setting = this.systemSettings.get(key);
    if (!setting) {
      return undefined;
    }
    const updated: SystemSetting = {
      ...setting,
      settingValue: value,
      updatedBy,
      updatedAt: new Date()
    };
    this.systemSettings.set(key, updated);
    return updated;
  }

  async deleteSystemSetting(key: string): Promise<boolean> {
    return this.systemSettings.delete(key);
  }

  // School customization methods (in-memory we'll store just one)
  private schoolCustomization: SchoolCustomization | undefined;

  async getSchoolCustomization(): Promise<SchoolCustomization | undefined> {
    return this.schoolCustomization;
  }

  async updateSchoolCustomization(updates: Partial<InsertSchoolCustomization>, updatedBy: string): Promise<SchoolCustomization> {
    // Remove fields that shouldn't be updated
    const { id, createdAt, updatedAt, updatedBy: _, ...safeUpdates } = updates as any;

    if (this.schoolCustomization) {
      this.schoolCustomization = {
        ...this.schoolCustomization,
        ...safeUpdates,
        updatedBy,
        updatedAt: new Date(),
      };
      return this.schoolCustomization;
    } else {
      return this.createSchoolCustomization({ ...safeUpdates, updatedBy });
    }
  }

  async createSchoolCustomization(customization: InsertSchoolCustomization): Promise<SchoolCustomization> {
    this.schoolCustomization = {
      id: randomUUID(),
      schoolName: "School Dismissal System",
      schoolLogo: null,
      primaryColor: "#3b82f6",
      secondaryColor: "#10b981",
      accentColor: "#f59e0b",
      timezone: "America/New_York",
      contactEmail: null,
      contactPhone: null,
      address: null,
      dismissalStartTime: "14:30",
      dismissalEndTime: "15:30",
      maxWaitTimeMinutes: 30,
      enableGeofencing: true,
      enableSmsNotifications: false,
      updatedBy: null,
      ...customization,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    return this.schoolCustomization;
  }

  // School management methods
  private schools: Map<string, School> = new Map();

  async getAllSchools(): Promise<School[]> {
    return Array.from(this.schools.values());
  }

  async getSchool(id: string): Promise<School | undefined> {
    return this.schools.get(id);
  }

  async createSchool(insertSchool: InsertSchool): Promise<School> {
    const id = randomUUID();
    const school: School = {
      id,
      name: insertSchool.name || '',
      slug: insertSchool.slug || '',
      address: insertSchool.address || null,
      city: insertSchool.city || null,
      state: insertSchool.state || null,
      zipCode: insertSchool.zipCode || null,
      phoneNumber: insertSchool.phoneNumber || null,
      email: insertSchool.email || null,
      isActive: insertSchool.isActive ?? true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.schools.set(id, school);
    return school;
  }

  async updateSchool(id: string, updates: Partial<InsertSchool>): Promise<School | undefined> {
    const school = this.schools.get(id);
    if (!school) return undefined;

    const updatedSchool = {
      ...school,
      ...updates,
      updatedAt: new Date(),
    };
    this.schools.set(id, updatedSchool);
    return updatedSchool;
  }

  async deleteSchool(id: string): Promise<boolean> {
    return this.schools.delete(id);
  }

  async getSchoolBySlug(slug: string): Promise<School | undefined> {
    return Array.from(this.schools.values()).find(school => school.slug === slug);
  }

  async getAdminsBySchool(schoolId: string): Promise<Admin[]> {
    return Array.from(this.admins.values()).filter(
      (admin) => admin.schoolId === schoolId
    );
  }

  async getTeachersBySchool(schoolId: string): Promise<Teacher[]> {
    return Array.from(this.teachers.values()).filter(
      (teacher) => teacher.schoolId === schoolId
    );
  }

  // Push subscription methods (MemStorage - not persistent)
  private pushSubscriptions = new Map<string, any>();

  async createPushSubscription(subscription: any): Promise<any> {
    const id = Math.random().toString(36).substring(7);
    const newSub = { ...subscription, id, createdAt: new Date(), lastUsedAt: new Date(), isActive: true };
    this.pushSubscriptions.set(id, newSub);
    return newSub;
  }

  async getPushSubscriptionsByParent(parentId: string): Promise<any[]> {
    return Array.from(this.pushSubscriptions.values()).filter(
      (sub) => sub.parentId === parentId && sub.isActive
    );
  }

  async updatePushSubscriptionLastUsed(id: string): Promise<void> {
    const sub = this.pushSubscriptions.get(id);
    if (sub) {
      sub.lastUsedAt = new Date();
    }
  }

  async deactivatePushSubscription(id: string): Promise<void> {
    const sub = this.pushSubscriptions.get(id);
    if (sub) {
      sub.isActive = false;
    }
  }

  async deletePushSubscriptionByEndpoint(endpoint: string): Promise<void> {
    for (const [id, sub] of this.pushSubscriptions.entries()) {
      if (sub.endpoint === endpoint) {
        this.pushSubscriptions.delete(id);
        break;
      }
    }
  }
}

console.log('[storage] Initializing storage...');
console.log('[storage] DATABASE_URL:', config.databaseUrl ? 'SET' : 'NOT SET');

const storageInstance = config.databaseUrl
  ? (() => {
      console.log('[storage] Using PostgresStorage with database');
      return new PostgresStorage(config.databaseUrl);
    })()
  : (() => {
      console.log('[storage] Using MemStorage (in-memory storage)');
      return new MemStorage();
    })();

export const storage = storageInstance;
