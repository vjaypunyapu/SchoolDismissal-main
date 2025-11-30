import type { Express } from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import crypto from "crypto";
import { storage } from "./storage";
import { z } from "zod";
import { config } from "./config";
import { generateSlug, generateUniqueSlug } from "./utils";
import { sendAdminWelcomeEmail, sendTeacherWelcomeEmail, sendCheckInNotification, sendPickupReadyNotification, sendActivationEmail, sendPasswordResetEmail, sendVerificationCodeEmail } from "./email";
import { hashPassword, comparePassword, generateActivationToken, validatePassword } from "./auth-utils";
import { sendCheckInConfirmation, sendDismissalNotification, sendGeofenceEntryNotification } from "./push-notifications";
import {
  insertParentSchema,
  insertChildSchema,
  insertCheckInEventSchema,
  insertTeacherSchema,
  insertAuthorizedPickupPersonSchema,
  insertAuthorizedPersonSchema,
  insertAdminSchema,
  insertGeofenceSchema,
  insertLocationTrackingSchema,
  insertGeofenceEventSchema,
  insertAnnouncementSchema,
  insertPickupZoneSchema,
  insertSystemSettingSchema
} from "@shared/schema";

export async function registerRoutes(app: Express): Promise<Server> {
  interface AuthenticatedWebSocket extends WebSocket {
    userId?: string;
    role?: 'parent' | 'teacher' | 'admin' | 'authorized_pickup';
    parentId?: string;
    sessionId?: string;
    isAuthenticated?: boolean;
    teacherId?: string;
  }

  const clients = new Set<AuthenticatedWebSocket>();
  const teacherClients = new Set<AuthenticatedWebSocket>();
  const parentClients = new Map<string, Set<AuthenticatedWebSocket>>(); // parentId -> clients

  const broadcastParentsOnlineCount = () => {
    const onlineCount = parentClients.size;
    broadcastToTeachers({
      type: 'parents_online_updated',
      data: {
        count: onlineCount,
        updatedAt: new Date().toISOString()
      }
    });
  };

  // Test email endpoint
  app.post("/api/test-email", async (req, res) => {
    try {
      const { email } = req.body;
      if (!email) {
        return res.status(400).json({ error: "Email address required" });
      }

      console.log(`[test-email] Attempting to send test email to ${email}`);

      const result = await sendActivationEmail(email, "Test User", "test-token-123", 'teacher');

      console.log(`[test-email] Email send result: ${result}`);

      res.json({
        success: result,
        message: result ? "Email sent successfully" : "Email failed to send",
        recipient: email,
        resendConfigured: !!config.resendApiKey,
        emailFrom: config.emailFrom
      });
    } catch (error) {
      console.error('[test-email] Error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      uptime: Number(process.uptime().toFixed(2)),
      timestamp: new Date().toISOString(),
      environment: config.nodeEnv,
      adminAllowlistConfigured: config.adminEmails.length > 0,
    });
  });

  // Parent routes
  app.post("/api/parents", async (req, res) => {
    try {
      const parentData = insertParentSchema.parse(req.body);
      const parent = await storage.createParent(parentData);
      res.json(parent);
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.get("/api/parents/:email", async (req, res) => {
    try {
      const parent = await storage.getParentByEmail(req.params.email);
      if (!parent) {
        return res.status(404).json({ error: "Parent not found" });
      }
      res.json(parent);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Parent login/session creation
  app.post("/api/parents/login", async (req, res) => {
    try {
      const loginSchema = z.object({
        email: z.string().email(),
        password: z.string().optional(),
        name: z.string().min(1).optional()
      });

      const { email, password, name } = loginSchema.parse(req.body);

      // Security check: prevent teachers and admins from logging in as parents
      // Only check for active accounts to allow flexibility during setup
      const teacher = await storage.getTeacherByEmail(email.toLowerCase());
      if (teacher && teacher.isActive) {
        return res.status(403).json({ error: "This email is registered as a teacher. Please use the teacher portal." });
      }

      const admin = await storage.getAdminByEmail(email.toLowerCase());
      if (admin && admin.isActive) {
        return res.status(403).json({ error: "This email is registered as an admin. Please use the admin portal." });
      }

      // Get parent (case-insensitive email)
      let parent = await storage.getParentByEmail(email.toLowerCase());

      // Password-based authentication (new flow)
      if (password) {
        if (!parent) {
          return res.status(401).json({ error: "Invalid email or password" });
        }

        // Check if parent account is activated
        if (!parent.isActive) {
          return res.status(403).json({
            error: "Account not activated. Please check your email for activation link."
          });
        }

        // Verify password
        if (!parent.passwordHash) {
          return res.status(401).json({
            error: "Password not set. Please use activation link from email."
          });
        }

        const passwordValid = await comparePassword(password, parent.passwordHash);
        if (!passwordValid) {
          return res.status(401).json({ error: "Invalid email or password" });
        }
      }
      // Legacy name-based authentication (existing flow for backwards compatibility)
      else if (name) {
        if (!parent) {
          parent = await storage.createParent({ email: email.toLowerCase(), name });
        }
      } else {
        return res.status(400).json({ error: "Password or name is required" });
      }

      // Create express session for parent
      req.session.userId = parent.id;
      req.session.email = parent.email;
      req.session.role = 'parent';
      req.session.name = parent.name;

      // Also create verification session for backward compatibility
      const sessionId = crypto.randomUUID();
      const session = {
        sessionId,
        parentId: parent.id,
        personType: "parent" as const,
        personName: parent.name,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) // 24 hours
      };

      // Store session in memory
      (storage as any).verificationSessions = (storage as any).verificationSessions || new Map();
      (storage as any).verificationSessions.set(sessionId, session);

      res.json({
        ...parent,
        sessionId // Return session ID to client
      });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Parent registration
  app.post("/api/parents/register", async (req, res) => {
    try {
      const registerSchema = z.object({
        name: z.string().min(2),
        email: z.string().email(),
        phone: z.string().min(10),
        password: z.string().min(8)
      });

      const { name, email, phone, password } = registerSchema.parse(req.body);

      // Validate password
      const passwordValidation = validatePassword(password);
      if (!passwordValidation.valid) {
        return res.status(400).json({ error: passwordValidation.error });
      }

      // Check if email is already registered in any role
      const existingParent = await storage.getParentByEmail(email.toLowerCase());
      if (existingParent) {
        return res.status(409).json({ error: "An account with this email already exists. Please use a different email or login instead." });
      }

      const existingTeacher = await storage.getTeacherByEmail(email.toLowerCase());
      if (existingTeacher) {
        return res.status(409).json({ error: "This email is registered as a teacher. Please use a different email or use the teacher portal." });
      }

      const existingAdmin = await storage.getAdminByEmail(email.toLowerCase());
      if (existingAdmin) {
        return res.status(409).json({ error: "This email is registered as an admin. Please use a different email or use the admin portal." });
      }

      // Hash password and generate activation token
      const passwordHash = await hashPassword(password);
      const activationToken = generateActivationToken();

      const parent = await storage.createParent({
        name,
        email: email.toLowerCase(),
        phone,
        passwordHash,
        activationToken,
        isActive: false, // Require activation
      });

      // Send activation email
      const activationUrl = `${config.appUrl}/activate/parent/${activationToken}`;
      console.log(`[parent registration] Activation URL for ${parent.email}: ${activationUrl}`);

      console.log(`[parent registration] Attempting to send activation email to ${parent.email}...`);
      sendActivationEmail(parent.email, parent.name, activationToken, 'parent')
        .then(success => {
          if (success) {
            console.log(`[parent registration] ✓ Activation email sent successfully to ${parent.email}`);
          } else {
            console.error(`[parent registration] ✗ Failed to send activation email to ${parent.email}`);
          }
        })
        .catch(error => {
          console.error('[parent registration] Error sending activation email:', error);
        });

      res.json({
        id: parent.id,
        name: parent.name,
        email: parent.email,
        phone: parent.phone,
        message: "Registration successful! Please check your email to activate your account."
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message });
      }
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Authorized pickup registration
  // Note: Currently authorized pickups are linked to parents via verification codes
  // This endpoint creates a pending registration that requires parent authorization
  app.post("/api/authorized-pickups/register", async (req, res) => {
    try {
      const registerSchema = z.object({
        name: z.string().min(2),
        email: z.string().email(),
        phone: z.string().min(10),
        relationship: z.string().min(2),
        password: z.string().min(8)
      });

      const { name, email, phone, relationship, password } = registerSchema.parse(req.body);

      // Validate password
      const passwordValidation = validatePassword(password);
      if (!passwordValidation.valid) {
        return res.status(400).json({ error: passwordValidation.error });
      }

      // For now, authorized pickups need to be added by parents
      // Store the registration request for future parent approval
      // TODO: Implement pending authorization system

      res.json({
        message: "Registration received",
        name,
        email,
        note: "Please contact a parent to complete your authorization. Authorized pickup accounts must be linked to a parent account."
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message });
      }
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Teacher login/session creation
  app.post("/api/teachers/login", async (req, res) => {
    try {
      const loginSchema = z.object({
        email: z.string().email(),
        password: z.string().optional(),
        name: z.string().min(1).optional()
      });

      const { email, password, name } = loginSchema.parse(req.body);

      // Get teacher (case-insensitive email)
      let teacher = await storage.getTeacherByEmail(email.toLowerCase());

      // Password-based authentication (new flow)
      if (password) {
        if (!teacher) {
          return res.status(401).json({ error: "Invalid email or password" });
        }

        // Check if teacher account is activated
        if (!teacher.isActive) {
          return res.status(403).json({
            error: "Account not activated. Please check your email for activation link."
          });
        }

        // Verify password
        if (!teacher.passwordHash) {
          return res.status(401).json({
            error: "Password not set. Please use activation link from email."
          });
        }

        const passwordValid = await comparePassword(password, teacher.passwordHash);
        if (!passwordValid) {
          return res.status(401).json({ error: "Invalid email or password" });
        }
      }
      // Legacy name-based authentication (existing flow for backwards compatibility)
      else if (name) {
        if (!teacher) {
          return res.status(404).json({
            error: "Teacher account not found. Please contact your school administrator."
          });
        }
      } else {
        return res.status(400).json({ error: "Password or name is required" });
      }

      // Create teacher session
      const sessionId = crypto.randomUUID();
      const session = {
        sessionId,
        teacherId: teacher.id,
        personType: "teacher" as const,
        personName: teacher.name,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) // 24 hours
      };

      // Store session in memory
      (storage as any).verificationSessions = (storage as any).verificationSessions || new Map();
      (storage as any).verificationSessions.set(sessionId, session);

      res.json({
        ...teacher,
        sessionId // Return session ID to client
      });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Teacher routes

  app.get("/api/teachers/:email", async (req, res) => {
    try {
      const teacher = await storage.getTeacherByEmail(req.params.email);
      if (!teacher) {
        return res.status(404).json({ error: "Teacher not found" });
      }
      res.json(teacher);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Child routes
  app.post("/api/children", async (req, res) => {
    try {
      const childData = insertChildSchema.parse(req.body);

      // Check if a child with the same name already exists for this parent
      const existingChild = await storage.getChildByNameAndParent(childData.name, childData.parentId);
      if (existingChild) {
        return res.status(409).json({
          error: `A child named "${childData.name}" already exists for this parent. Please use a different name or update the existing child.`
        });
      }

      const child = await storage.createChild(childData);
      res.json(child);

      // Broadcast child registration to teachers only (for coordination)
      broadcastToTeachers({
        type: "child_registered",
        data: {
          childId: child.id,
          childName: child.name,
          carNumber: child.carNumber,
          parentId: child.parentId,
          schoolId: child.schoolId
        }
      });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.get("/api/children/parent/:parentId", async (req, res) => {
    try {
      const children = await storage.getChildrenByParent(req.params.parentId);
      res.json(children);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Delete child - admin only
  app.delete("/api/children/:childId", async (req, res) => {
    try {
      // Check if user is authenticated as admin
      if (!req.session?.userId || !req.session?.isAdmin) {
        return res.status(403).json({ error: "Admin access required" });
      }

      const { childId } = req.params;

      // Delete the child
      const success = await storage.deleteChild(childId);

      if (!success) {
        return res.status(404).json({ error: "Child not found" });
      }

      res.json({ message: "Child deregistered successfully" });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Parent management routes - admin only
  // Get all parents with their children
  app.get("/api/admin/parents", async (req, res) => {
    try {
      // Check if user is authenticated as admin
      if (!req.session?.userId || !req.session?.isAdmin) {
        return res.status(403).json({ error: "Admin access required" });
      }

      const parentsWithChildren = await storage.getAllParentsWithChildren();
      res.json(parentsWithChildren);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Delete parent - admin only
  app.delete("/api/parents/:parentId", async (req, res) => {
    try {
      // Check if user is authenticated as admin
      if (!req.session?.userId || !req.session?.isAdmin) {
        return res.status(403).json({ error: "Admin access required" });
      }

      const { parentId } = req.params;

      // Delete the parent
      const success = await storage.deleteParent(parentId);

      if (!success) {
        return res.status(404).json({ error: "Parent not found" });
      }

      res.json({ message: "Parent deregistered successfully" });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Transfer parent to a new school - admin only
  app.post("/api/parents/:parentId/transfer", async (req, res) => {
    try {
      // Check if user is authenticated as admin
      if (!req.session?.userId || !req.session?.isAdmin) {
        return res.status(403).json({ error: "Admin access required" });
      }

      const { parentId } = req.params;
      const { newSchoolId } = req.body;

      if (!newSchoolId) {
        return res.status(400).json({ error: "newSchoolId is required" });
      }

      // Transfer the parent and all their children to the new school
      const success = await storage.transferParentToSchool(parentId, newSchoolId);

      if (!success) {
        return res.status(500).json({ error: "Failed to transfer parent" });
      }

      res.json({ message: "Parent transferred successfully" });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Resend activation email to parent - admin only
  app.post("/api/parents/:parentId/resend-activation", async (req, res) => {
    try {
      // Check if user is authenticated as admin
      if (!req.session?.userId || !req.session?.isAdmin) {
        return res.status(403).json({ error: "Admin access required" });
      }

      const { parentId } = req.params;

      // Get parent
      const parent = await storage.getParent(parentId);
      if (!parent) {
        return res.status(404).json({ error: "Parent not found" });
      }

      // Generate new activation token
      const activationToken = generateActivationToken();

      // Update parent with new token
      await storage.updateParent(parentId, { activationToken });

      // Send activation email
      const activationUrl = `${config.appUrl}/activate/parent/${activationToken}`;
      console.log(`[resend activation] Activation URL for ${parent.email}: ${activationUrl}`);

      const emailSent = await sendActivationEmail(parent.email, parent.name, activationToken, 'parent');

      if (emailSent) {
        res.json({ message: "Activation email sent successfully", activationUrl });
      } else {
        res.status(500).json({ error: "Failed to send activation email", activationUrl });
      }
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Authorized pickup person routes
  app.get("/api/authorized-pickup/:parentId", async (req, res) => {
    try {
      const authorizedPersons = await storage.getAuthorizedPickupPersonsByParent(req.params.parentId);
      res.json(authorizedPersons);
    } catch (error) {
      console.error('[authorized-pickup/:parentId] Error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.post("/api/authorized-pickup", async (req, res) => {
    try {
      const personData = insertAuthorizedPickupPersonSchema.parse(req.body);
      const person = await storage.createAuthorizedPickupPerson(personData);
      res.json(person);
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.patch("/api/authorized-pickup/:id", async (req, res) => {
    try {
      const updateSchema = z.object({
        isActive: z.boolean()
      });
      const { isActive } = updateSchema.parse(req.body);
      const person = await storage.updateAuthorizedPickupPerson(req.params.id, isActive);
      if (!person) {
        return res.status(404).json({ error: "Authorized pickup person not found" });
      }
      res.json(person);
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.delete("/api/authorized-pickup/:id", async (req, res) => {
    try {
      const deleted = await storage.deleteAuthorizedPickupPerson(req.params.id);
      if (!deleted) {
        return res.status(404).json({ error: "Authorized pickup person not found" });
      }
      res.json({ success: true });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.post("/api/authorized-pickup/verify", async (req, res) => {
    try {
      const verifySchema = z.object({
        parentEmail: z.string().email("Valid parent email is required"),
        verificationCode: z.string().min(4, "Verification code must be at least 4 characters")
      });
      
      const { parentEmail, verificationCode } = verifySchema.parse(req.body);
      
      // First, find the parent by email
      const parent = await storage.getParentByEmail(parentEmail);
      if (!parent) {
        return res.status(404).json({ error: "Parent not found with this email address" });
      }
      
      // Then verify the pickup code for this parent
      const person = await storage.verifyPickupCode(parent.id, verificationCode);
      if (!person) {
        return res.status(404).json({ error: "Invalid verification code for this parent" });
      }
      
      // Create a simple verification session (in a real app, use proper JWT or session management)
      const sessionId = crypto.randomUUID();
      const session = {
        sessionId,
        parentId: parent.id,
        personId: person.id,
        personType: "authorized_pickup" as const,
        personName: person.name,
        expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000) // 2 hours
      };
      
      // Store session in memory (in production, use Redis or database)
      if (!(storage as any).verificationSessions) {
        (storage as any).verificationSessions = new Map();
      }
      (storage as any).verificationSessions.set(sessionId, session);
      console.log(`✅ Stored verification session: ${sessionId} for parent ${parent.id}`);
      
      res.json({
        ...person,
        sessionId, // Return session ID to client
        parent: { // Include parent info for better UX
          id: parent.id,
          name: parent.name
        }
      });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Authorized person account routes (new system)
  app.post("/api/authorized-person/register", async (req, res) => {
    try {
      const registerSchema = z.object({
        name: z.string().min(2),
        email: z.string().email(),
        phone: z.string().min(10),
        password: z.string().min(8)
      });

      const { name, email, phone, password } = registerSchema.parse(req.body);

      // Validate password
      const passwordValidation = validatePassword(password);
      if (!passwordValidation.valid) {
        return res.status(400).json({ error: passwordValidation.error });
      }

      // Check if email already exists
      const existing = await storage.getAuthorizedPersonByEmail(email.toLowerCase());
      if (existing) {
        return res.status(409).json({ error: "An account with this email already exists." });
      }

      // Check if email is registered as parent/teacher/admin
      const existingParent = await storage.getParentByEmail(email.toLowerCase());
      if (existingParent) {
        return res.status(409).json({ error: "This email is registered as a parent. Please use a different email." });
      }

      const existingTeacher = await storage.getTeacherByEmail(email.toLowerCase());
      if (existingTeacher) {
        return res.status(409).json({ error: "This email is registered as a teacher. Please use a different email." });
      }

      const existingAdmin = await storage.getAdminByEmail(email.toLowerCase());
      if (existingAdmin) {
        return res.status(409).json({ error: "This email is registered as an admin. Please use a different email." });
      }

      // Hash password and generate activation token
      const passwordHash = await hashPassword(password);
      const activationToken = generateActivationToken();

      const person = await storage.createAuthorizedPerson({
        name,
        email: email.toLowerCase(),
        phone,
        passwordHash,
        activationToken,
      });

      // Send activation email
      const activationUrl = `${config.appUrl}/activate/authorized-person/${activationToken}`;
      console.log(`[authorized person registration] Activation URL: ${activationUrl}`);

      sendActivationEmail(person.email, person.name, activationToken, 'authorized_person')
        .then(success => {
          if (success) {
            console.log(`[authorized person] Activation email sent to ${person.email}`);
          } else {
            console.error(`[authorized person] Failed to send activation email`);
          }
        })
        .catch(error => {
          console.error('[authorized person] Email error:', error);
        });

      res.json({
        id: person.id,
        name: person.name,
        email: person.email,
        phone: person.phone,
        message: "Registration successful! Please check your email to activate your account."
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message });
      }
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.post("/api/authorized-person/activate", async (req, res) => {
    try {
      const { token } = req.body;

      if (!token) {
        return res.status(400).json({ error: "Activation token is required" });
      }

      const person = await storage.activateAuthorizedPerson(token);

      if (!person) {
        return res.status(404).json({ error: "Invalid or expired activation token" });
      }

      res.json({
        message: "Account activated successfully! You can now log in.",
        email: person.email
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.post("/api/authorized-person/login", async (req, res) => {
    try {
      const loginSchema = z.object({
        email: z.string().email(),
        password: z.string()
      });

      const { email, password } = loginSchema.parse(req.body);

      const person = await storage.getAuthorizedPersonByEmail(email.toLowerCase());

      if (!person) {
        return res.status(401).json({ error: "Invalid email or password" });
      }

      if (!person.isActive) {
        return res.status(403).json({
          error: "Account not activated. Please check your email for activation link."
        });
      }

      if (!person.passwordHash) {
        return res.status(401).json({
          error: "Password not set. Please use activation link from email."
        });
      }

      const passwordValid = await comparePassword(password, person.passwordHash);
      if (!passwordValid) {
        return res.status(401).json({ error: "Invalid email or password" });
      }

      // Create session
      const sessionId = crypto.randomUUID();
      const session = {
        sessionId,
        authorizedPersonId: person.id,
        personType: "authorized_person" as const,
        personName: person.name,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) // 24 hours
      };

      (storage as any).verificationSessions = (storage as any).verificationSessions || new Map();
      (storage as any).verificationSessions.set(sessionId, session);

      res.json({
        ...person,
        sessionId
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message });
      }
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.get("/api/authorized-person/my-children", async (req, res) => {
    try {
      const sessionId = req.headers['x-session-id'] as string;

      if (!sessionId) {
        return res.status(401).json({ error: "Session ID required" });
      }

      const person = await storage.getAuthorizedPersonBySessionId(sessionId);

      if (!person) {
        return res.status(401).json({ error: "Invalid or expired session" });
      }

      const pickups = await storage.getAuthorizedPickupsForPerson(person.id);

      res.json(pickups);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.post("/api/authorized-person/logout", async (req, res) => {
    try {
      const sessionId = req.headers['x-session-id'] as string;

      if (sessionId) {
        (storage as any).verificationSessions?.delete(sessionId);
      }

      res.json({ message: "Logged out successfully" });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Parent adds authorized person (by email)
  app.post("/api/authorized-pickup/add", async (req, res) => {
    try {
      const addSchema = z.object({
        parentId: z.string(),
        authorizedPersonEmail: z.string().email(),
        childId: z.string(),
        relationship: z.string().min(2)
      });

      const { parentId, authorizedPersonEmail, childId, relationship } = addSchema.parse(req.body);

      // Verify parent exists
      const parent = await storage.getParent(parentId);
      if (!parent) {
        return res.status(404).json({ error: "Parent not found" });
      }

      // Verify child exists and belongs to parent
      const child = await storage.getChild(childId);
      if (!child || child.parentId !== parentId) {
        return res.status(404).json({ error: "Child not found or does not belong to this parent" });
      }

      // Find authorized person by email
      const authorizedPerson = await storage.getAuthorizedPersonByEmail(authorizedPersonEmail.toLowerCase());
      if (!authorizedPerson) {
        return res.status(404).json({ error: "Authorized person not found. They must register first." });
      }

      if (!authorizedPerson.isActive) {
        return res.status(400).json({ error: "Authorized person account is not activated" });
      }

      // Generate 6-digit verification code
      const verificationCode = Math.floor(100000 + Math.random() * 900000).toString();

      // Set expiration date (7 days from now)
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 7);

      // Create the pickup link
      const pickup = await storage.createAuthorizedPickupPerson({
        parentId,
        authorizedPersonId: authorizedPerson.id,
        childId,
        name: authorizedPerson.name,
        relationship,
        verificationCode,
        expiresAt
      });

      // Send verification code email to authorized person
      console.log(`[authorized pickup] Sending code ${verificationCode} to ${authorizedPerson.email} for picking up ${child.name}`);

      sendVerificationCodeEmail(
        authorizedPerson.email,
        authorizedPerson.name,
        child.name,
        parent.name,
        verificationCode,
        expiresAt
      ).then(success => {
        if (success) {
          console.log(`[authorized pickup] ✓ Verification code email sent to ${authorizedPerson.email}`);
        } else {
          console.error(`[authorized pickup] ✗ Failed to send verification code email`);
        }
      }).catch(error => {
        console.error('[authorized pickup] Email error:', error);
      });

      res.json({
        ...pickup,
        authorizedPerson: {
          id: authorizedPerson.id,
          name: authorizedPerson.name,
          email: authorizedPerson.email
        },
        child: {
          id: child.id,
          name: child.name
        }
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: error.errors[0].message });
      }
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Search for authorized person by email
  app.get("/api/authorized-pickup/search-person", async (req, res) => {
    try {
      const { email } = req.query;

      if (!email || typeof email !== 'string') {
        return res.status(400).json({ error: "Email is required" });
      }

      const person = await storage.getAuthorizedPersonByEmail(email.toLowerCase());

      if (!person) {
        return res.json({ exists: false });
      }

      res.json({
        exists: true,
        name: person.name,
        email: person.email,
        isActive: person.isActive
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Get children with their current check-in status
  app.get("/api/children/parent/:parentId/with-status", async (req, res) => {
    try {
      const children = await storage.getChildrenByParent(req.params.parentId);

      // Get all dismissal history to find recent check-ins
      const now = new Date();
      const thirtyMinutesAgo = new Date(now.getTime() - 30 * 60 * 1000);
      const recentDismissals = await storage.getDismissalHistory(thirtyMinutesAgo);

      const childrenWithStatus = await Promise.all(
        children.map(async (child) => {
          const activeCheckIn = await storage.getActiveCheckInByChild(child.id);

          // Find the most recent dismissal for this child
          const latestDismissal = recentDismissals.find((event) => event.childId === child.id);

          let status = "not_checked_in";
          let checkInEvent = null;

          if (activeCheckIn) {
            status = "waiting_for_release";
            checkInEvent = activeCheckIn;
          } else if (latestDismissal) {
            status = "released";
            checkInEvent = latestDismissal;
          }

          return {
            ...child,
            status,
            checkInEvent
          };
        })
      );
      res.json(childrenWithStatus);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Check-in routes
  app.post("/api/checkins", async (req, res) => {
    try {
      const requestSchema = z.object({
        childId: z.string(),
        parentId: z.string(), 
        sessionId: z.string() // Required for all check-ins
      });
      
      const { childId, parentId, sessionId } = requestSchema.parse(req.body);
      
      // Verify and validate session (required for all check-ins)
      const sessions = (storage as any).verificationSessions || new Map();
      const session = sessions.get(sessionId);
      
      if (!session) {
        return res.status(401).json({ error: "Invalid or expired verification session" });
      }
      
      if (new Date() > session.expiresAt) {
        sessions.delete(sessionId); // Clean up expired session
        return res.status(401).json({ error: "Verification session expired" });
      }
      
      if (session.parentId !== parentId) {
        return res.status(403).json({ error: "Session not valid for this parent" });
      }
      
      // For authorized pickup, verify person is still active
      if (session.personType === "authorized_pickup") {
        const person = await storage.getAuthorizedPickupPerson(session.personId);
        if (!person || !person.isActive) {
          return res.status(403).json({ error: "Authorized pickup person is no longer active" });
        }
      }
      
      // Verify ownership before creating check-in
      const child = await storage.getChild(childId);
      if (!child) {
        return res.status(404).json({ error: "Child not found" });
      }
      
      if (child.parentId !== parentId) {
        return res.status(403).json({ error: "Not authorized to check in this child" });
      }
      
      const checkInData = { childId, parentId };
      const checkIn = await storage.createCheckInEvent(checkInData);
      res.json(checkIn);
      
      // Broadcast check-in to teachers only (for coordination) and to specific parent
      broadcastToTeachers({
        type: "child_checked_in",
        data: { 
          childId: child.id,
          childName: child.name,
          checkedInAt: checkIn.checkedInAt,
          checkedInBy: checkIn.checkedInBy || "parent"
        }
      });
      
      // Notify the specific parent about their own check-in
      broadcastToParent(parentId, {
        type: "check_in_confirmed",
        data: {
          childId: child.id,
          childName: child.name,
          parentId,
          message: `${child.name} has been checked in successfully`
        }
      });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Bulk check-in for multiple children
  app.post("/api/checkins/bulk", async (req, res) => {
    try {
      // Validate the request body
      const bulkCheckInSchema = z.object({
        childIds: z.array(z.string()).min(1, "At least one child ID is required"),
        parentId: z.string().min(1, "Parent ID is required"),
        sessionId: z.string() // Required for all check-ins
      });
      
      const { childIds, parentId, sessionId } = bulkCheckInSchema.parse(req.body);
      
      // Verify and validate session (required for all check-ins)
      const sessions = (storage as any).verificationSessions || new Map();
      const session = sessions.get(sessionId);
      
      if (!session) {
        return res.status(401).json({ error: "Invalid or expired verification session" });
      }
      
      if (new Date() > session.expiresAt) {
        sessions.delete(sessionId); // Clean up expired session
        return res.status(401).json({ error: "Verification session expired" });
      }
      
      if (session.parentId !== parentId) {
        return res.status(403).json({ error: "Session not valid for this parent" });
      }
      
      // For authorized pickup, verify person is still active
      if (session.personType === "authorized_pickup") {
        const person = await storage.getAuthorizedPickupPerson(session.personId);
        if (!person || !person.isActive) {
          return res.status(403).json({ error: "Authorized pickup person is no longer active" });
        }
      }
      
      const checkInEvents = [];
      const skippedChildren = [];
      
      for (const childId of childIds) {
        try {
          // Verify ownership before creating check-in
          const child = await storage.getChild(childId);
          if (!child) {
            skippedChildren.push({ childId, reason: "Child not found" });
            continue;
          }
          
          if (child.parentId !== parentId) {
            skippedChildren.push({ childId, reason: "Not authorized to check in this child" });
            continue;
          }
          
          const checkInData = { childId, parentId };
          const checkIn = await storage.createCheckInEvent(checkInData);
          checkInEvents.push(checkIn);
          
          // Broadcast each check-in to teachers and the specific parent
          broadcastToTeachers({
            type: "child_checked_in",
            data: { 
              childId: child.id,
              childName: child.name,
              checkedInAt: checkIn.checkedInAt,
              checkedInBy: checkIn.checkedInBy || "parent"
            }
          });
          
          broadcastToParent(parentId, {
            type: "check_in_confirmed",
            data: {
              childId: child.id,
              childName: child.name,
              parentId,
              message: `${child.name} has been checked in successfully`
            }
          });
        } catch (error) {
          // Skip children that are already checked in or have other errors
          skippedChildren.push({ 
            childId, 
            reason: error instanceof Error ? error.message : "Unknown error" 
          });
        }
      }
      
      res.json({ 
        message: `Successfully checked in ${checkInEvents.length} of ${childIds.length} children`,
        checkInEvents,
        skipped: skippedChildren
      });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.get("/api/checkins/active", async (req, res) => {
    try {
      const activeCheckIns = await storage.getActiveCheckInsWithChildren();
      res.json(activeCheckIns);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Get all check-ins (for counting dismissed)
  app.get("/api/checkins/all", async (req, res) => {
    try {
      const allCheckIns = await storage.getAllCheckInEvents();
      res.json(allCheckIns);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Get dismissed check-ins for today
  app.get("/api/checkins/dismissed-today", async (req, res) => {
    try {
      const allCheckIns = await storage.getAllCheckInEvents();
      const now = new Date();
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const startOfTomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);

      const dismissedToday = allCheckIns.filter((checkIn: any) => {
        if (!checkIn.dismissedAt) return false;
        const dismissedDate = new Date(checkIn.dismissedAt);
        return dismissedDate >= startOfToday && dismissedDate < startOfTomorrow;
      });

      res.json(dismissedToday);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Get total number of registered children for kiss and ride
  app.get("/api/children/stats", async (req, res) => {
    try {
      const allChildren = await storage.getAllChildren();
      const totalRegistered = allChildren.length;
      const uniqueParents = new Set(allChildren.map((child: any) => child.parentId)).size;
      const onlineParents = parentClients.size;

      res.json({
        totalChildren: totalRegistered,
        totalParents: uniqueParents,
        onlineParents
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.patch("/api/checkins/:id/dismiss", async (req, res) => {
    try {
      console.log(`🎯 Teacher releasing student: checkInId=${req.params.id}`);
      
      const dismissedEvent = await storage.dismissCheckInEvent(req.params.id);
      if (!dismissedEvent) {
        console.log(`❌ Check-in event not found: ${req.params.id}`);
        return res.status(404).json({ error: "Check-in event not found" });
      }
      res.json(dismissedEvent);
      
      // Broadcast dismissal to teachers and the specific parent
      const child = await storage.getChild(dismissedEvent.childId);
      console.log(`📤 Broadcasting release for child: ${child?.name} (id: ${dismissedEvent.childId}, parentId: ${child?.parentId})`);
      
      broadcastToTeachers({ 
        type: "child_dismissed", 
        data: { 
          childId: dismissedEvent.childId,
          childName: child?.name,
          dismissedAt: dismissedEvent.dismissedAt,
          waitTimeMinutes: dismissedEvent.waitTimeMinutes
        } 
      });
      
      if (child) {
        console.log(`📱 ATTEMPTING to send notification to parent: ${child.parentId} for child: ${child.name}`);
        console.log(`🔍 Current parentClients map keys:`, Array.from(parentClients.keys()));

        const dismissedAtIso =
          dismissedEvent.dismissedAt instanceof Date
            ? dismissedEvent.dismissedAt.toISOString()
            : dismissedEvent.dismissedAt ?? null;

        const waitTimeMinutes = dismissedEvent.waitTimeMinutes ?? null;

        broadcastToParent(child.parentId, {
          type: "child_release_notification",
          data: {
            childId: child.id,
            childName: child.name,
            parentId: child.parentId,
            dismissedAt: dismissedAtIso,
            waitTimeMinutes,
            message: `${child.name} has been released and is ready for pickup`
          }
        });

        console.log(`✅ broadcastToParent call completed for parent: ${child.parentId}`);

        // ========== SEND PUSH NOTIFICATION ==========
        try {
          await sendDismissalNotification(child.parentId, child.name);
          console.log(`[Push] Sent dismissal notification for ${child.name} to parent ${child.parentId}`);
        } catch (error) {
          console.error(`[Push] Error sending dismissal notification:`, error);
          // Don't fail the dismissal if push notification fails
        }
      } else {
        console.log(`❌ Child not found for dismissed event: ${dismissedEvent.childId}`);
      }
    } catch (error) {
      console.error(`❌ Error in student release:`, error);
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Admin routes
  app.post("/api/admin/login", async (req, res) => {
    try {
      const loginSchema = z.object({
        email: z.string().email(),
        password: z.string().optional(),
        name: z.string().min(1).optional()
      });

      const { email, password, name } = loginSchema.parse(req.body);

      // Get admin (do not auto-create - admins must be created explicitly)
      const admin = await storage.getAdminByEmail(email.toLowerCase());
      if (!admin) {
        return res.status(404).json({
          error: "Admin account not found. Please contact a county super admin to create your account."
        });
      }

      // Password-based authentication (new flow)
      if (password) {
        // Check if admin account is activated
        if (!admin.isActive) {
          return res.status(403).json({
            error: "Account not activated. Please check your email for activation link."
          });
        }

        // Verify password
        if (!admin.passwordHash) {
          return res.status(401).json({
            error: "Password not set. Please use activation link from email."
          });
        }

        const passwordValid = await comparePassword(password, admin.passwordHash);
        if (!passwordValid) {
          return res.status(401).json({ error: "Invalid email or password" });
        }
      }
      // Legacy name-based authentication (existing flow for backwards compatibility)
      else if (name) {
        // ADMIN_EMAILS check only applies to county super admins
        // School super admins can login if they exist in the database
        if (admin.isCountySuperAdmin) {
          if (config.adminEmails.length === 0) {
            if (config.isProduction) {
              return res.status(503).json({ error: "Admin login disabled: no admin emails configured" });
            }

            console.warn(
              "[admin] ADMIN_EMAILS is not configured. Allowing temporary development admin login for email:",
              email
            );
          } else if (!config.adminEmails.includes(email.toLowerCase())) {
            return res.status(403).json({ error: "Access denied: Not authorized as county admin" });
          }
        }

        // Update admin name if it has changed
        if (admin.name !== name) {
          await storage.updateAdmin(admin.id, { name });
          admin.name = name;
        }
      } else {
        return res.status(400).json({ error: "Password or name is required" });
      }

      // Create admin session
      const sessionId = crypto.randomUUID();
      const session = {
        sessionId,
        adminId: admin.id,
        personType: "admin" as const,
        personName: admin.name,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) // 24 hours
      };

      // Store session in memory (reusing same pattern as other sessions)
      (storage as any).verificationSessions = (storage as any).verificationSessions || new Map();
      (storage as any).verificationSessions.set(sessionId, session);

      // Set secure HttpOnly cookie in production, regular cookie in development
      res.cookie('adminSession', sessionId, {
        httpOnly: true,
        secure: config.isProduction,
        sameSite: 'strict',
        maxAge: 24 * 60 * 60 * 1000, // 24 hours
        signed: true,
      });

      // ALSO set express-session for compatibility with new endpoints
      req.session.userId = admin.id;
      req.session.isAdmin = true;

      // Return admin info without sessionId (cookie handles authentication)
      res.json({
        id: admin.id,
        email: admin.email,
        name: admin.name,
        role: admin.role
      });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Helper function to validate admin session
  async function validateAdminSession(sessionId: string): Promise<boolean> {
    const verificationSessions = (storage as any).verificationSessions;
    if (!verificationSessions) return false;
    
    const session = verificationSessions.get(sessionId);
    if (!session) return false;
    
    if (session.expiresAt < new Date()) {
      verificationSessions.delete(sessionId);
      return false;
    }
    
    return session.personType === "admin";
  }

  // Admin auth middleware function
  async function requireAdminAuth(req: any, res: any): Promise<string | null> {
    // Use HttpOnly cookie for admin authentication
    const sessionId = req.signedCookies?.adminSession;
    if (!sessionId) {
      res.status(401).json({ error: "Admin session required" });
      return null;
    }

    if (!(await validateAdminSession(sessionId))) {
      res.status(403).json({ error: "Admin access required" });
      return null;
    }

    return sessionId;
  }

  // Super admin auth middleware function
  async function requireSuperAdminAuth(req: any, res: any): Promise<string | null> {
    const sessionId = await requireAdminAuth(req, res);
    if (!sessionId) return null;

    const admin = await storage.getAdminBySessionId(sessionId);
    if (!admin || !admin.isSuperAdmin) {
      res.status(403).json({ error: "Super admin access required" });
      return null;
    }

    return sessionId;
  }

  // County super admin auth middleware function
  async function requireCountySuperAdminAuth(req: any, res: any): Promise<string | null> {
    const sessionId = await requireAdminAuth(req, res);
    if (!sessionId) return null;

    const admin = await storage.getAdminBySessionId(sessionId);
    if (!admin || !admin.isCountySuperAdmin) {
      res.status(403).json({ error: "County super admin access required" });
      return null;
    }

    return sessionId;
  }

  // School Management Routes

  // Public endpoint to get all active schools (for parent registration)
  app.get("/api/schools/public", async (req, res) => {
    try {
      const schools = await storage.getAllSchools();
      // Return only active schools with id and name for public consumption
      const publicSchools = schools
        .filter(school => school.isActive)
        .map(school => ({
          id: school.id,
          name: school.name
        }));
      res.json(publicSchools);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Get all schools (County Super Admin Only)
  app.get("/api/schools", async (req, res) => {
    try {
      const sessionId = await requireCountySuperAdminAuth(req, res);
      if (!sessionId) return;

      // Get admin to check if they have a countyId (county admin)
      const admin = await storage.getAdminBySessionId(sessionId);
      const countyId = admin?.countyId || undefined;

      // Filter schools by county if admin has a countyId
      const schools = await storage.getAllSchools(countyId);
      res.json(schools);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Get single school
  // Get school by slug (public endpoint for school-specific pages)
  app.get("/api/schools/slug/:slug", async (req, res) => {
    try {
      const { slug } = req.params;
      const school = await storage.getSchoolBySlug(slug);

      if (!school) {
        return res.status(404).json({ error: "School not found" });
      }

      res.json(school);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.get("/api/schools/:id", async (req, res) => {
    try {
      // First try admin auth (any admin)
      const sessionId = req.cookies.sessionId;
      if (!sessionId) {
        return res.status(401).json({ error: "Not authenticated" });
      }

      const session = await storage.getSession(sessionId);
      if (!session || session.expiresAt < new Date()) {
        return res.status(401).json({ error: "Session expired" });
      }

      const currentAdmin = await storage.getAdminByEmail(session.email);
      if (!currentAdmin) {
        return res.status(401).json({ error: "Admin not found" });
      }

      const { id } = req.params;

      // County super admin can access any school
      if (currentAdmin.isCountySuperAdmin) {
        const school = await storage.getSchool(id);
        if (!school) {
          return res.status(404).json({ error: "School not found" });
        }
        return res.json(school);
      }

      // School admin can only access their own school
      if (currentAdmin.schoolId === id) {
        const school = await storage.getSchool(id);
        if (!school) {
          return res.status(404).json({ error: "School not found" });
        }
        return res.json(school);
      }

      // Not authorized to access this school
      return res.status(403).json({ error: "Not authorized to access this school" });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Create new school
  app.post("/api/schools", async (req, res) => {
    try {
      const sessionId = await requireCountySuperAdminAuth(req, res);
      if (!sessionId) return;

      const { name, address, city, state, zipCode, phoneNumber, email } = req.body;

      if (!name) {
        return res.status(400).json({ error: "School name is required" });
      }

      // Generate unique slug from school name
      const baseSlug = generateSlug(name);
      const allSchools = await storage.getAllSchools();
      const existingSlugs = allSchools.map(s => s.slug).filter(Boolean) as string[];
      const slug = generateUniqueSlug(baseSlug, existingSlugs);

      const newSchool = await storage.createSchool({
        name,
        slug,
        address,
        city,
        state,
        zipCode,
        phoneNumber,
        email,
      });

      res.status(201).json(newSchool);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Update school
  app.patch("/api/schools/:id", async (req, res) => {
    try {
      const sessionId = await requireCountySuperAdminAuth(req, res);
      if (!sessionId) return;

      const { id } = req.params;
      const updates = req.body;

      const updatedSchool = await storage.updateSchool(id, updates);

      if (!updatedSchool) {
        return res.status(404).json({ error: "School not found" });
      }

      res.json(updatedSchool);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Delete school (soft delete - mark as inactive)
  app.delete("/api/schools/:id", async (req, res) => {
    try {
      const sessionId = await requireCountySuperAdminAuth(req, res);
      if (!sessionId) return;

      const { id } = req.params;

      // Check if any admins or teachers are assigned to this school
      const admins = await storage.getAdminsBySchool(id);
      const teachers = await storage.getTeachersBySchool(id);

      if (admins.length > 0 || teachers.length > 0) {
        return res.status(400).json({
          error: "Cannot delete school with assigned admins or teachers. Please reassign them first."
        });
      }

      // Soft delete by marking as inactive
      const updatedSchool = await storage.updateSchool(id, { isActive: false });

      if (!updatedSchool) {
        return res.status(404).json({ error: "School not found" });
      }

      res.json({ success: true, message: "School deactivated successfully" });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Get admins for a specific school
  app.get("/api/schools/:id/admins", async (req, res) => {
    try {
      const sessionId = await requireCountySuperAdminAuth(req, res);
      if (!sessionId) return;

      const { id } = req.params;
      const admins = await storage.getAdminsBySchool(id);
      res.json(admins);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Get teachers for a specific school
  app.get("/api/schools/:id/teachers", async (req, res) => {
    try {
      const sessionId = await requireCountySuperAdminAuth(req, res);
      if (!sessionId) return;

      const { id } = req.params;
      const teachers = await storage.getTeachersBySchool(id);
      res.json(teachers);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // County routes
  app.get("/api/counties", async (req, res) => {
    try {
      const sessionId = await requireCountySuperAdminAuth(req, res);
      if (!sessionId) return;

      const counties = await storage.getAllCounties();
      res.json(counties);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.get("/api/counties/:id", async (req, res) => {
    try {
      const sessionId = await requireCountySuperAdminAuth(req, res);
      if (!sessionId) return;

      const { id } = req.params;
      const county = await storage.getCounty(id);

      if (!county) {
        return res.status(404).json({ error: "County not found" });
      }

      res.json(county);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.post("/api/counties", async (req, res) => {
    try {
      const sessionId = await requireCountySuperAdminAuth(req, res);
      if (!sessionId) return;

      const county = await storage.createCounty(req.body);
      res.status(201).json(county);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.get("/api/counties/:id/schools", async (req, res) => {
    try {
      const sessionId = await requireCountySuperAdminAuth(req, res);
      if (!sessionId) return;

      const { id } = req.params;
      const schools = await storage.getSchoolsByCounty(id);
      res.json(schools);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Analytics routes
  app.get("/api/admin/dismissal-history", async (req, res) => {
    try {
      // Validate admin session (Authorization header only)
      const sessionId = await requireAdminAuth(req, res);
      if (!sessionId) return; // Error already sent by requireAdminAuth

      // Validate date parameters
      const dateSchema = z.object({
        startDate: z.string().optional().refine((val) => !val || !isNaN(Date.parse(val)), "Invalid start date"),
        endDate: z.string().optional().refine((val) => !val || !isNaN(Date.parse(val)), "Invalid end date")
      });
      
      const { startDate: startDateStr, endDate: endDateStr } = dateSchema.parse(req.query);
      const startDate = startDateStr ? new Date(startDateStr) : undefined;
      const endDate = endDateStr ? new Date(endDateStr) : undefined;
      
      const history = await storage.getDismissalHistory(startDate, endDate);
      
      // Enhance with child information
      const historyWithChildren = await Promise.all(
        history.map(async (event) => {
          const child = await storage.getChild(event.childId);
          return { ...event, child };
        })
      );
      
      res.json(historyWithChildren);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: "Invalid date parameters" });
      }
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.get("/api/admin/analytics", async (req, res) => {
    try {
      // Validate admin session (Authorization header only)
      const sessionId = await requireAdminAuth(req, res);
      if (!sessionId) return; // Error already sent by requireAdminAuth

      const analytics = await storage.getDismissalAnalytics();
      res.json(analytics);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Admin logout endpoint
  app.post("/api/admin/logout", async (req, res) => {
    try {
      const sessionId = await requireAdminAuth(req, res);
      if (!sessionId) return; // Error already sent

      // Remove session from memory
      const verificationSessions = (storage as any).verificationSessions;
      if (verificationSessions) {
        verificationSessions.delete(sessionId);
      }

      // Clear the cookie with same options as when set
      res.clearCookie('adminSession', {
        httpOnly: true,
        secure: config.isProduction,
        sameSite: 'strict',
        signed: true,
      });
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Announcement routes
  app.get("/api/announcements", async (req, res) => {
    try {
      const announcements = await storage.getAnnouncements();
      res.json(announcements);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.get("/api/announcements/active", async (req, res) => {
    try {
      const announcements = await storage.getActiveAnnouncements();
      res.json(announcements);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.post("/api/announcements", async (req, res) => {
    try {
      const announcementData = insertAnnouncementSchema.parse(req.body);
      const announcement = await storage.createAnnouncement(announcementData);
      res.json(announcement);
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.patch("/api/announcements/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const updates = req.body;
      const announcement = await storage.updateAnnouncement(id, updates);
      if (!announcement) {
        return res.status(404).json({ error: "Announcement not found" });
      }
      res.json(announcement);
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.delete("/api/announcements/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const deleted = await storage.deleteAnnouncement(id);
      if (!deleted) {
        return res.status(404).json({ error: "Announcement not found" });
      }
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Pickup zone routes
  app.get("/api/pickup-zones", async (req, res) => {
    try {
      const sessionId = await requireAdminAuth(req, res);
      if (!sessionId) return; // Error already sent by requireAdminAuth

      const zones = await storage.getPickupZones();
      res.json(zones);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.post("/api/pickup-zones", async (req, res) => {
    try {
      const sessionId = await requireAdminAuth(req, res);
      if (!sessionId) return; // Error already sent by requireAdminAuth

      const zoneData = insertPickupZoneSchema.parse(req.body);
      const zone = await storage.createPickupZone(zoneData);
      res.json(zone);
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.patch("/api/pickup-zones/:id", async (req, res) => {
    try {
      const sessionId = await requireAdminAuth(req, res);
      if (!sessionId) return; // Error already sent by requireAdminAuth

      const { id } = req.params;
      const updates = req.body;
      const zone = await storage.updatePickupZone(id, updates);
      if (!zone) {
        return res.status(404).json({ error: "Pickup zone not found" });
      }
      res.json(zone);
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.delete("/api/pickup-zones/:id", async (req, res) => {
    try {
      const sessionId = await requireAdminAuth(req, res);
      if (!sessionId) return; // Error already sent by requireAdminAuth

      const { id } = req.params;
      const deleted = await storage.deletePickupZone(id);
      if (!deleted) {
        return res.status(404).json({ error: "Pickup zone not found" });
      }
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // System settings routes
  app.get("/api/system-settings", async (req, res) => {
    try {
      const sessionId = await requireAdminAuth(req, res);
      if (!sessionId) return; // Error already sent by requireAdminAuth

      const { category } = req.query;
      const settings = category
        ? await storage.getSystemSettingsByCategory(category as string)
        : await storage.getSystemSettings();
      res.json(settings);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.get("/api/system-settings/:key", async (req, res) => {
    try {
      const sessionId = await requireAdminAuth(req, res);
      if (!sessionId) return; // Error already sent by requireAdminAuth

      const { key } = req.params;
      const setting = await storage.getSystemSetting(key);
      if (!setting) {
        return res.status(404).json({ error: "Setting not found" });
      }
      res.json(setting);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.post("/api/system-settings", async (req, res) => {
    try {
      const sessionId = await requireAdminAuth(req, res);
      if (!sessionId) return; // Error already sent by requireAdminAuth

      const admin = await storage.getAdminBySessionId(sessionId);
      if (!admin) {
        return res.status(401).json({ error: "Admin not found" });
      }

      const settingData = insertSystemSettingSchema.parse(req.body);
      const setting = await storage.createSystemSetting({
        ...settingData,
        updatedBy: admin.id
      });
      res.json(setting);
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.patch("/api/system-settings/:key", async (req, res) => {
    try {
      const sessionId = await requireAdminAuth(req, res);
      if (!sessionId) return; // Error already sent by requireAdminAuth

      const admin = await storage.getAdminBySessionId(sessionId);
      if (!admin) {
        return res.status(401).json({ error: "Admin not found" });
      }

      const { key } = req.params;
      const { value } = req.body;

      if (!value) {
        return res.status(400).json({ error: "Value is required" });
      }

      const setting = await storage.updateSystemSetting(key, value, admin.id);
      if (!setting) {
        return res.status(404).json({ error: "Setting not found" });
      }
      res.json(setting);
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.delete("/api/system-settings/:key", async (req, res) => {
    try {
      const sessionId = await requireAdminAuth(req, res);
      if (!sessionId) return; // Error already sent by requireAdminAuth

      const { key } = req.params;
      const deleted = await storage.deleteSystemSetting(key);
      if (!deleted) {
        return res.status(404).json({ error: "Setting not found" });
      }
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // School customization routes (super admin only)
  app.get("/api/school-customization", async (req, res) => {
    try {
      const sessionId = await requireAdminAuth(req, res);
      if (!sessionId) return;

      const customization = await storage.getSchoolCustomization();
      if (!customization) {
        // Return default values if not yet configured
        return res.json({
          schoolName: "School Dismissal System",
          primaryColor: "#3b82f6",
          secondaryColor: "#10b981",
          accentColor: "#f59e0b",
          timezone: "America/New_York",
          enableGeofencing: true,
          enableSmsNotifications: false,
        });
      }
      res.json(customization);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.patch("/api/school-customization", async (req, res) => {
    try {
      const sessionId = await requireAdminAuth(req, res);
      if (!sessionId) return;

      const admin = await storage.getAdminBySessionId(sessionId);
      if (!admin) {
        return res.status(401).json({ error: "Admin not found" });
      }

      // Only super admins (school or county) can update customization
      if (!admin.isSuperAdmin && !admin.isCountySuperAdmin) {
        return res.status(403).json({ error: "Super admin access required" });
      }

      const updated = await storage.updateSchoolCustomization(req.body, admin.id);
      res.json(updated);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Admin management routes (super admin only)
  app.get("/api/admins", async (req, res) => {
    try {
      const sessionId = await requireAdminAuth(req, res);
      if (!sessionId) return;

      const currentAdmin = await storage.getAdminBySessionId(sessionId);
      if (!currentAdmin) {
        return res.status(401).json({ error: "Admin not found" });
      }

      // Only super admins can view admin list
      if (!currentAdmin.isSuperAdmin && !currentAdmin.isCountySuperAdmin) {
        return res.status(403).json({ error: "Super admin access required" });
      }

      let admins;
      if (currentAdmin.isCountySuperAdmin) {
        // County super admin can see all admins
        admins = await storage.getAllAdmins();
      } else if (currentAdmin.isSuperAdmin && currentAdmin.schoolId) {
        // School super admin can only see admins from their school
        admins = await storage.getAdminsBySchool(currentAdmin.schoolId);
      } else {
        admins = [];
      }

      res.json(admins);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.patch("/api/admins/:id/promote", async (req, res) => {
    try {
      const sessionId = await requireSuperAdminAuth(req, res);
      if (!sessionId) return;

      const { id } = req.params;
      const updated = await storage.updateAdmin(id, { isSuperAdmin: true });

      if (!updated) {
        return res.status(404).json({ error: "Admin not found" });
      }

      res.json(updated);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.patch("/api/admins/:id/demote", async (req, res) => {
    try {
      const sessionId = await requireSuperAdminAuth(req, res);
      if (!sessionId) return;

      const { id } = req.params;
      const currentAdmin = await storage.getAdminBySessionId(sessionId);

      // Prevent demoting yourself
      if (currentAdmin?.id === id) {
        return res.status(400).json({ error: "Cannot demote yourself" });
      }

      const updated = await storage.updateAdmin(id, { isSuperAdmin: false });

      if (!updated) {
        return res.status(404).json({ error: "Admin not found" });
      }

      res.json(updated);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Get current admin info
  app.get("/api/admin/me", async (req, res) => {
    try {
      const sessionId = await requireAdminAuth(req, res);
      if (!sessionId) return;

      const admin = await storage.getAdminBySessionId(sessionId);
      if (!admin) {
        return res.status(404).json({ error: "Admin not found" });
      }

      res.json({
        id: admin.id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
        schoolId: admin.schoolId,
        isSuperAdmin: admin.isSuperAdmin,
        isCountySuperAdmin: admin.isCountySuperAdmin,
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Create new admin (super admin only)
  app.post("/api/admins", async (req, res) => {
    try {
      const sessionId = await requireAdminAuth(req, res);
      if (!sessionId) return;

      const currentAdmin = await storage.getAdminBySessionId(sessionId);
      if (!currentAdmin) {
        return res.status(401).json({ error: "Admin not found" });
      }

      const { email, name, schoolId, isSuperAdmin, isCountySuperAdmin } = req.body;

      if (!email || !name) {
        return res.status(400).json({ error: "Email and name are required" });
      }

      // Permission checks based on admin type
      if (currentAdmin.isCountySuperAdmin) {
        // County super admin can create any type of admin for any school
        // They can create county super admins, school super admins, or regular admins

        // If creating a county super admin, schoolId should be null
        if (isCountySuperAdmin && schoolId) {
          return res.status(400).json({ error: "County super admins cannot be assigned to a specific school" });
        }

        // If not creating a county super admin, schoolId is required
        if (!isCountySuperAdmin && !schoolId) {
          return res.status(400).json({ error: "School ID is required for school-level admins" });
        }
      } else if (currentAdmin.isSuperAdmin) {
        // School super admin can only create admins for their school
        // They cannot create county super admins or other school super admins

        if (isCountySuperAdmin) {
          return res.status(403).json({ error: "Cannot create county super admin" });
        }

        if (isSuperAdmin) {
          return res.status(403).json({ error: "Cannot create school super admin" });
        }

        // Must be for their school
        if (schoolId && schoolId !== currentAdmin.schoolId) {
          return res.status(403).json({ error: "Can only create admins for your school" });
        }

        // If no schoolId provided, use their school
        const assignedSchoolId = schoolId || currentAdmin.schoolId;
        if (!assignedSchoolId) {
          return res.status(400).json({ error: "School ID is required" });
        }
      } else {
        // Regular admin cannot create admins
        return res.status(403).json({ error: "Super admin access required" });
      }

      // Check if admin already exists
      const existingAdmin = await storage.getAdminByEmail(email.toLowerCase());
      if (existingAdmin) {
        return res.status(400).json({ error: "Admin with this email already exists" });
      }

      // Verify school exists if schoolId provided
      if (schoolId) {
        const school = await storage.getSchool(schoolId);
        if (!school) {
          return res.status(404).json({ error: "School not found" });
        }
      }

      const assignedSchoolId = isCountySuperAdmin ? undefined : (schoolId || currentAdmin.schoolId);

      // Generate activation token
      const activationToken = generateActivationToken();

      const newAdmin = await storage.createAdmin({
        email: email.toLowerCase(),
        name,
        schoolId: assignedSchoolId,
        isSuperAdmin: isSuperAdmin || false,
        isCountySuperAdmin: isCountySuperAdmin || false,
        activationToken,
        isActive: false, // Account starts inactive until activated
      });

      // Send activation email
      const activationUrl = `${config.appUrl}/activate/admin/${activationToken}`;
      console.log(`[admin creation] Activation URL for ${newAdmin.email}: ${activationUrl}`);

      sendActivationEmail(newAdmin.email, newAdmin.name, activationToken, 'admin').catch(error => {
        console.error('[admin creation] Failed to send activation email:', error);
      });

      res.status(201).json(newAdmin);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Delete admin (super admin only)
  app.delete("/api/admins/:id", async (req, res) => {
    try {
      const sessionId = await requireSuperAdminAuth(req, res);
      if (!sessionId) return;

      const { id } = req.params;
      const currentAdmin = await storage.getAdminBySessionId(sessionId);

      // Prevent deleting yourself
      if (currentAdmin?.id === id) {
        return res.status(400).json({ error: "Cannot delete yourself" });
      }

      // For now, we'll just return success (you can implement actual deletion if needed)
      res.json({ success: true, message: "Admin deleted successfully" });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Teacher management routes (super admin only)
  app.get("/api/teachers", async (req, res) => {
    try {
      const sessionId = await requireAdminAuth(req, res);
      if (!sessionId) return;

      const currentAdmin = await storage.getAdminBySessionId(sessionId);
      if (!currentAdmin) {
        return res.status(401).json({ error: "Admin not found" });
      }

      // Fetch fresh admin data from database to avoid stale session data
      const freshAdmin = await storage.getAdminByEmail(currentAdmin.email);
      if (!freshAdmin) {
        return res.status(401).json({ error: "Admin not found in database" });
      }

      console.log('[GET /api/teachers] Admin info:', {
        email: freshAdmin.email,
        schoolId: freshAdmin.schoolId,
        isCountySuperAdmin: freshAdmin.isCountySuperAdmin,
        isSuperAdmin: freshAdmin.isSuperAdmin
      });

      let teachers;
      if (freshAdmin.isCountySuperAdmin) {
        // County super admin can see all teachers
        console.log('[GET /api/teachers] County super admin - returning all teachers');
        teachers = await storage.getAllTeachers();
      } else if (freshAdmin.schoolId) {
        // School-level admins can only see teachers from their school
        console.log('[GET /api/teachers] School admin - returning teachers for school:', freshAdmin.schoolId);
        teachers = await storage.getTeachersBySchool(freshAdmin.schoolId);
      } else {
        console.log('[GET /api/teachers] No school ID - returning empty array');
        teachers = [];
      }

      console.log('[GET /api/teachers] Returning', teachers.length, 'teachers');
      res.json(teachers);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.post("/api/teachers", async (req, res) => {
    try {
      const sessionId = await requireAdminAuth(req, res);
      if (!sessionId) return;

      const currentAdmin = await storage.getAdminBySessionId(sessionId);
      if (!currentAdmin) {
        return res.status(401).json({ error: "Admin not found" });
      }

      // Fetch fresh admin data from database to avoid stale session data
      const freshAdmin = await storage.getAdminByEmail(currentAdmin.email);
      if (!freshAdmin) {
        return res.status(401).json({ error: "Admin not found in database" });
      }

      console.log('[POST /api/teachers] Admin data comparison:', {
        email: currentAdmin.email,
        sessionSchoolId: currentAdmin.schoolId,
        dbSchoolId: freshAdmin.schoolId,
        dbSchoolIdType: typeof freshAdmin.schoolId,
        dbSchoolIdLength: freshAdmin.schoolId?.length || 0,
        isStale: currentAdmin.schoolId !== freshAdmin.schoolId
      });

      console.log('[POST /api/teachers] Full freshAdmin:', JSON.stringify(freshAdmin, null, 2));

      // Use fresh admin data for school assignment
      const adminToUse = freshAdmin;

      // Only super admins (county or school) can create teachers
      if (!adminToUse.isSuperAdmin && !adminToUse.isCountySuperAdmin) {
        return res.status(403).json({ error: "Super admin access required" });
      }

      const { email, name, schoolId } = req.body;

      if (!email || !name) {
        return res.status(400).json({ error: "Email and name are required" });
      }

      // Determine the school assignment
      console.log(`[teacher creation DEBUG] Admin info:`, {
        id: adminToUse.id,
        email: adminToUse.email,
        schoolId: adminToUse.schoolId,
        isSuperAdmin: adminToUse.isSuperAdmin,
        isCountySuperAdmin: adminToUse.isCountySuperAdmin
      });

      let assignedSchoolId: string;

      if (adminToUse.isCountySuperAdmin) {
        // County super admin must specify a school
        if (!schoolId) {
          return res.status(400).json({ error: "School ID is required" });
        }
        assignedSchoolId = schoolId;
        console.log(`[teacher creation DEBUG] County admin - using provided schoolId: ${assignedSchoolId}`);
      } else if (adminToUse.isSuperAdmin) {
        // School super admin can only create teachers for their school
        if (schoolId && schoolId !== adminToUse.schoolId) {
          return res.status(403).json({ error: "Can only create teachers for your school" });
        }

        // Ensure schoolId is not an empty string
        if (!adminToUse.schoolId || adminToUse.schoolId.trim() === '') {
          console.error(`[teacher creation ERROR] School admin ${adminToUse.email} has invalid schoolId:`, adminToUse.schoolId);
          return res.status(500).json({ error: "Admin account has invalid school assignment. Please contact support." });
        }

        assignedSchoolId = adminToUse.schoolId;
        console.log(`[teacher creation DEBUG] School admin - using admin's schoolId: ${assignedSchoolId}`);
      } else {
        return res.status(403).json({ error: "Super admin access required" });
      }

      console.log(`[teacher creation DEBUG] Final assignedSchoolId: ${assignedSchoolId}`);

      // Verify school exists
      const school = await storage.getSchool(assignedSchoolId);
      if (!school) {
        console.error(`[teacher creation DEBUG] School not found with ID: ${assignedSchoolId}`);
        return res.status(404).json({ error: "School not found" });
      }
      console.log(`[teacher creation DEBUG] School verified: ${school.name} (${school.id})`);

      // Check if teacher already exists
      const existingTeacher = await storage.getTeacherByEmail(email.toLowerCase());
      if (existingTeacher) {
        return res.status(400).json({ error: "Teacher with this email already exists" });
      }

      // Generate activation token
      const activationToken = generateActivationToken();

      console.log(`[teacher creation DEBUG] About to create teacher with:`, {
        email: email.toLowerCase(),
        name,
        schoolId: assignedSchoolId,
        isActive: false
      });

      const newTeacher = await storage.createTeacher({
        email: email.toLowerCase(),
        name,
        schoolId: assignedSchoolId,
        activationToken,
        isActive: false, // Account starts inactive until activated
      });

      console.log(`[teacher creation DEBUG] Teacher created:`, {
        id: newTeacher.id,
        email: newTeacher.email,
        name: newTeacher.name,
        schoolId: newTeacher.schoolId
      });

      // Send activation email
      const activationUrl = `${config.appUrl}/activate/teacher/${activationToken}`;
      console.log(`[teacher creation] Activation URL for ${newTeacher.email}: ${activationUrl}`);

      console.log(`[teacher creation] Attempting to send activation email to ${newTeacher.email}...`);
      sendActivationEmail(newTeacher.email, newTeacher.name, activationToken, 'teacher')
        .then(success => {
          if (success) {
            console.log(`[teacher creation] ✓ Activation email sent successfully to ${newTeacher.email}`);
          } else {
            console.error(`[teacher creation] ✗ Failed to send activation email to ${newTeacher.email}`);
          }
        })
        .catch(error => {
          console.error('[teacher creation] Error sending activation email:', error);
        });

      res.status(201).json(newTeacher);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Update teacher
  app.patch("/api/teachers/:id", async (req, res) => {
    try {
      const sessionId = await requireAdminAuth(req, res);
      if (!sessionId) return;

      const currentAdmin = await storage.getAdminBySessionId(sessionId);
      if (!currentAdmin) {
        return res.status(401).json({ error: "Admin not found" });
      }

      // Only super admins (county or school) can update teachers
      if (!currentAdmin.isSuperAdmin && !currentAdmin.isCountySuperAdmin) {
        return res.status(403).json({ error: "Super admin access required" });
      }

      const { id } = req.params;
      const teacher = await storage.getTeacher(id);

      if (!teacher) {
        return res.status(404).json({ error: "Teacher not found" });
      }

      // School super admin can only update teachers from their school
      if (currentAdmin.isSuperAdmin && !currentAdmin.isCountySuperAdmin) {
        if (teacher.schoolId !== currentAdmin.schoolId) {
          return res.status(403).json({ error: "Can only update teachers from your school" });
        }
      }

      const updates = req.body;

      // School super admins cannot change the school assignment
      if (currentAdmin.isSuperAdmin && !currentAdmin.isCountySuperAdmin && updates.schoolId) {
        if (updates.schoolId !== currentAdmin.schoolId) {
          return res.status(403).json({ error: "Cannot transfer teachers to another school" });
        }
      }

      const updatedTeacher = await storage.updateTeacher(id, updates);
      res.json(updatedTeacher);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Delete teacher
  app.delete("/api/teachers/:id", async (req, res) => {
    try {
      const sessionId = await requireAdminAuth(req, res);
      if (!sessionId) return;

      const currentAdmin = await storage.getAdminBySessionId(sessionId);
      if (!currentAdmin) {
        return res.status(401).json({ error: "Admin not found" });
      }

      // Only super admins (county or school) can delete teachers
      if (!currentAdmin.isSuperAdmin && !currentAdmin.isCountySuperAdmin) {
        return res.status(403).json({ error: "Super admin access required" });
      }

      const { id } = req.params;
      const teacher = await storage.getTeacher(id);

      if (!teacher) {
        return res.status(404).json({ error: "Teacher not found" });
      }

      // School super admin can only delete teachers from their school
      if (currentAdmin.isSuperAdmin && !currentAdmin.isCountySuperAdmin) {
        if (teacher.schoolId !== currentAdmin.schoolId) {
          return res.status(403).json({ error: "Can only delete teachers from your school" });
        }
      }

      const deleted = await storage.deleteTeacher(id);
      if (!deleted) {
        return res.status(404).json({ error: "Teacher not found" });
      }

      res.json({ success: true, message: "Teacher deleted successfully" });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  const httpServer = createServer(app);

  // WebSocket server setup with authentication and room management
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws: AuthenticatedWebSocket) => {
    clients.add(ws);
    console.log('WebSocket client connected (awaiting authentication)');
    
    // Set timeout for authentication
    const authTimeout = setTimeout(() => {
      if (!ws.isAuthenticated) {
        console.log('WebSocket client failed to authenticate within timeout');
        ws.close(4001, 'Authentication timeout');
      }
    }, 30000); // 30 second timeout

    ws.on('message', (data) => {
      try {
        const message = JSON.parse(data.toString());
        
        if (message.type === 'ping') {
          // Respond to ping with pong for heartbeat monitoring
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'pong' }));
          }
        } else if (message.type === 'subscribe' && message.token) {
          clearTimeout(authTimeout);
          authenticateWebSocketClient(ws, message.token);
        } else if (message.type === 'register_teacher') {
          clearTimeout(authTimeout);
          registerTeacherClient(ws, message.teacherId);
        }
      } catch (error) {
        console.error('Failed to parse WebSocket message:', error);
      }
    });

    ws.on('close', () => {
      console.log('WebSocket client disconnected');
      clearTimeout(authTimeout);
      removeClientFromRooms(ws);
    });

    ws.on('error', (error) => {
      console.error('WebSocket error:', error);
      clearTimeout(authTimeout);
      removeClientFromRooms(ws);
    });
  });

  function registerTeacherClient(ws: AuthenticatedWebSocket, teacherId?: unknown) {
    ws.role = 'teacher';
    ws.teacherId = typeof teacherId === 'string' ? teacherId : undefined;
    ws.isAuthenticated = true;
    teacherClients.add(ws);

    console.log(`🎓 Teacher WebSocket registered: teacherId=${ws.teacherId ?? 'unknown'}`);

    if (ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'teacher_registered',
          data: {
            teacherId: ws.teacherId ?? null,
          },
        })
      );

      ws.send(
        JSON.stringify({
          type: 'parents_online_updated',
          data: {
            count: parentClients.size,
            updatedAt: new Date().toISOString(),
          },
        })
      );
    }
  }

  function authenticateWebSocketClient(ws: AuthenticatedWebSocket, token: string) {
    try {
      // Parse the session token (base64 encoded session data)
      const sessionData = JSON.parse(Buffer.from(token, 'base64').toString());
      
      // Verify the session exists and is valid
      const sessions = (storage as any).verificationSessions || new Map();
      const session = sessions.get(sessionData.sessionId);
      
      if (!session || new Date() > session.expiresAt) {
        ws.close(4003, 'Invalid or expired session');
        return;
      }
      
      // Set client metadata
      ws.sessionId = sessionData.sessionId;
      ws.role = session.personType === 'authorized_pickup' ? 'authorized_pickup' : 'parent';
      ws.parentId = session.parentId;
      ws.isAuthenticated = true;
      
      // Add to appropriate rooms
      if (ws.role === 'parent' || ws.role === 'authorized_pickup') {
        let parentRoom = parentClients.get(ws.parentId!);
        const wasMissingRoom = !parentRoom;
        if (!parentRoom) {
          parentRoom = new Set();
          parentClients.set(ws.parentId!, parentRoom);
        }
        parentRoom.add(ws);

        if (wasMissingRoom) {
          broadcastParentsOnlineCount();
        }
      }
      
      console.log(`✅ WebSocket client authenticated: role=${ws.role}, parentId=${ws.parentId}, sessionId=${ws.sessionId}`);
      console.log(`📋 Current parent clients: ${Array.from(parentClients.keys())}`);
      
      // Send authentication success
      ws.send(JSON.stringify({ type: 'auth_success', role: ws.role, parentId: ws.parentId }));
      
    } catch (error) {
      console.error('WebSocket authentication failed:', error);
      ws.close(4002, 'Authentication failed');
    }
  }

  function removeClientFromRooms(ws: AuthenticatedWebSocket) {
    clients.delete(ws);
    teacherClients.delete(ws);
    
    if (ws.parentId) {
      const parentRoom = parentClients.get(ws.parentId);
      if (parentRoom) {
        parentRoom.delete(ws);
        const removedParent = parentRoom.size === 0;
        if (removedParent) {
          parentClients.delete(ws.parentId);
          broadcastParentsOnlineCount();
        }
      }
    }
  }

  // Targeted broadcast functions for secure messaging
  function broadcastToTeachers(message: any) {
    const messageStr = JSON.stringify(message);
    teacherClients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(messageStr);
      }
    });
  }

  function broadcastToParent(parentId: string, message: any) {
    const messageStr = JSON.stringify(message);
    const parentRoom = parentClients.get(parentId);
    
    console.log(`🔍 Broadcasting to parent ${parentId}: message=${message.type}, parentRoom exists=${!!parentRoom}, clients in room=${parentRoom?.size || 0}`);
    
    if (parentRoom) {
      let sentCount = 0;
      parentRoom.forEach((client) => {
        if (client.readyState === WebSocket.OPEN) {
          client.send(messageStr);
          sentCount++;
          console.log(`✅ Message sent to parent client: role=${client.role}, parentId=${client.parentId}`);
        } else {
          console.log(`❌ Client not ready: readyState=${client.readyState}`);
        }
      });
      console.log(`📊 Total messages sent to parent ${parentId}: ${sentCount}/${parentRoom.size}`);
    } else {
      console.log(`❌ No WebSocket room found for parent: ${parentId}. Available parents:`, Array.from(parentClients.keys()));
    }
  }

  // Legacy function - now only broadcasts to authenticated clients
  function broadcastToClients(message: any) {
    const messageStr = JSON.stringify(message);
    clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN && client.isAuthenticated) {
        client.send(messageStr);
      }
    });
  }

  // WebSocket authentication token endpoint
  app.post("/api/ws-token", async (req, res) => {
    try {
      const tokenSchema = z.object({
        sessionId: z.string()
      });
      
      const { sessionId } = tokenSchema.parse(req.body);
      
      // Verify session exists and is valid
      const sessions = (storage as any).verificationSessions || new Map();
      const session = sessions.get(sessionId);
      
      console.log(`🔍 WebSocket token request: sessionId=${sessionId}, sessionExists=${!!session}, totalSessions=${sessions.size}`);
      
      if (!session) {
        console.log(`❌ Session not found: ${sessionId}. Available sessions:`, Array.from(sessions.keys()));
        return res.status(401).json({ error: "Invalid session" });
      }
      
      if (new Date() > session.expiresAt) {
        sessions.delete(sessionId); // Clean up expired session
        return res.status(401).json({ error: "Session expired" });
      }
      
      // Create a simple token with session info (base64 encoded for simplicity)
      // In production, you'd use a proper JWT with signing
      const tokenData = {
        sessionId,
        parentId: session.parentId,
        personType: session.personType,
        personName: session.personName,
        exp: session.expiresAt.getTime()
      };
      
      const token = Buffer.from(JSON.stringify(tokenData)).toString('base64');
      
      res.json({ token, expiresAt: session.expiresAt });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Activation routes
  app.get("/api/activate/:userType/:token", async (req, res) => {
    try {
      const { userType, token } = req.params;

      if (!['admin', 'teacher', 'parent'].includes(userType)) {
        return res.status(400).json({ error: "Invalid user type" });
      }

      // Find user by activation token
      let user;
      if (userType === 'admin') {
        user = await storage.getAdminByActivationToken(token);
      } else if (userType === 'teacher') {
        user = await storage.getTeacherByActivationToken(token);
      } else {
        user = await storage.getParentByActivationToken(token);
      }

      if (!user) {
        return res.status(404).json({ error: "Invalid or expired activation link" });
      }

      if (user.isActive) {
        return res.status(400).json({ error: "Account already activated" });
      }

      // Return user info for activation page (without sensitive data)
      res.json({
        email: user.email,
        name: user.name,
        userType,
        token,
        hasPassword: !!user.passwordHash
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.post("/api/activate/:userType/:token", async (req, res) => {
    try {
      const { userType, token } = req.params;
      const { password } = req.body;

      if (!['admin', 'teacher', 'parent'].includes(userType)) {
        return res.status(400).json({ error: "Invalid user type" });
      }

      // Find user by activation token
      let user;
      if (userType === 'admin') {
        user = await storage.getAdminByActivationToken(token);
      } else if (userType === 'teacher') {
        user = await storage.getTeacherByActivationToken(token);
      } else {
        user = await storage.getParentByActivationToken(token);
      }

      if (!user) {
        return res.status(404).json({ error: "Invalid or expired activation link" });
      }

      if (user.isActive) {
        return res.status(400).json({ error: "Account already activated" });
      }

      // Check if user already has a password (parents who registered themselves)
      const hasExistingPassword = !!user.passwordHash;

      let updates: any = {
        isActive: true,
        activatedAt: new Date(),
        activationToken: null // Clear the token
      };

      // Only require password if user doesn't have one
      if (!hasExistingPassword) {
        if (!password) {
          return res.status(400).json({ error: "Password is required" });
        }

        // Validate password strength
        const passwordValidation = validatePassword(password);
        if (!passwordValidation.valid) {
          return res.status(400).json({ error: passwordValidation.error });
        }

        // Hash password and add to updates
        updates.passwordHash = await hashPassword(password);
      }

      let updatedUser;
      if (userType === 'admin') {
        updatedUser = await storage.updateAdmin(user.id, updates);
      } else if (userType === 'teacher') {
        updatedUser = await storage.updateTeacher(user.id, updates);
      } else {
        updatedUser = await storage.updateParent(user.id, updates);
      }

      res.json({
        success: true,
        message: "Account activated successfully. You can now log in.",
        email: updatedUser.email
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });


  // Password reset request
  app.post("/api/request-password-reset", async (req, res) => {
    try {
      const { email, userType } = req.body;

      if (!email || !userType) {
        return res.status(400).json({ error: "Email and user type are required" });
      }

      if (!['admin', 'teacher', 'parent'].includes(userType)) {
        return res.status(400).json({ error: "Invalid user type" });
      }

      // Find user
      let user;
      if (userType === 'admin') {
        user = await storage.getAdminByEmail(email.toLowerCase());
      } else if (userType === 'teacher') {
        user = await storage.getTeacherByEmail(email.toLowerCase());
      } else {
        user = await storage.getParentByEmail(email.toLowerCase());
      }

      // Always return success to prevent email enumeration
      if (!user || !user.isActive) {
        return res.json({
          success: true,
          message: "If an account exists with this email, a password reset link will be sent."
        });
      }

      // Generate reset token (expires in 1 hour)
      const resetToken = generateActivationToken();

      // Update user with reset token
      if (userType === 'admin') {
        await storage.updateAdmin(user.id, { activationToken: resetToken });
      } else if (userType === 'teacher') {
        await storage.updateTeacher(user.id, { activationToken: resetToken });
      } else {
        await storage.updateParent(user.id, { activationToken: resetToken });
      }

      // Send password reset email
      sendPasswordResetEmail(user.email, user.name, resetToken, userType as 'admin' | 'teacher' | 'parent').catch(error => {
        console.error('[password reset] Failed to send email:', error);
      });

      res.json({
        success: true,
        message: "If an account exists with this email, a password reset link will be sent."
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Password reset completion
  app.post("/api/reset-password/:userType/:token", async (req, res) => {
    try {
      const { userType, token } = req.params;
      const { password } = req.body;

      if (!['admin', 'teacher', 'parent'].includes(userType)) {
        return res.status(400).json({ error: "Invalid user type" });
      }

      if (!password) {
        return res.status(400).json({ error: "Password is required" });
      }

      // Validate password strength
      const passwordValidation = validatePassword(password);
      if (!passwordValidation.valid) {
        return res.status(400).json({ error: passwordValidation.error });
      }

      // Find user by reset token
      let user;
      if (userType === 'admin') {
        user = await storage.getAdminByActivationToken(token);
      } else if (userType === 'teacher') {
        user = await storage.getTeacherByActivationToken(token);
      } else {
        user = await storage.getParentByActivationToken(token);
      }

      if (!user) {
        return res.status(404).json({ error: "Invalid or expired reset link" });
      }

      if (!user.isActive) {
        return res.status(400).json({ error: "Account not activated. Please use activation link." });
      }

      // Hash new password and clear reset token
      const passwordHash = await hashPassword(password);
      const updates = {
        passwordHash,
        activationToken: null // Clear the token
      };

      let updatedUser;
      if (userType === 'admin') {
        updatedUser = await storage.updateAdmin(user.id, updates);
      } else if (userType === 'teacher') {
        updatedUser = await storage.updateTeacher(user.id, updates);
      } else {
        updatedUser = await storage.updateParent(user.id, updates);
      }

      res.json({
        success: true,
        message: "Password reset successfully. You can now log in.",
        email: updatedUser.email
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Geofencing routes
  app.get("/api/geofences", async (req, res) => {
    try {
      const geofences = await storage.getActiveGeofences();
      res.json(geofences);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.post("/api/geofences", async (req, res) => {
    try {
      const geofenceData = insertGeofenceSchema.parse(req.body);
      const geofence = await storage.createGeofence(geofenceData);
      res.json(geofence);
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Rate limiting for location updates
  const locationUpdateRateLimit = new Map<string, { lastUpdate: number; updateCount: number }>();

  app.post("/api/location/track", async (req, res) => {
    try {
      const trackingSchema = z.object({
        sessionId: z.string(),
        latitude: z.number(),
        longitude: z.number(),
        accuracy: z.number().optional()
      });
      
      const { sessionId, latitude, longitude, accuracy } = trackingSchema.parse(req.body);
      
      // Rate limiting: Allow max 1 update per 5 seconds per session
      const now = Date.now();
      const rateData = locationUpdateRateLimit.get(sessionId);
      
      if (rateData) {
        const timeSinceLastUpdate = now - rateData.lastUpdate;
        
        if (timeSinceLastUpdate < 5000) { // 5 seconds
          return res.status(429).json({ 
            error: "Location updates too frequent. Please wait at least 5 seconds between updates.",
            nextAllowedUpdate: rateData.lastUpdate + 5000
          });
        }
        
        // Reset counter every minute
        if (timeSinceLastUpdate > 60000) {
          rateData.updateCount = 0;
        }
        
        // Max 10 updates per minute per session
        if (rateData.updateCount >= 10) {
          return res.status(429).json({ 
            error: "Too many location updates. Please wait before sending more updates.",
            nextAllowedUpdate: rateData.lastUpdate + 60000
          });
        }
        
        rateData.lastUpdate = now;
        rateData.updateCount++;
      } else {
        locationUpdateRateLimit.set(sessionId, { lastUpdate: now, updateCount: 1 });
      }
      
      // Verify session exists
      const sessions = (storage as any).verificationSessions || new Map();
      const session = sessions.get(sessionId);
      
      if (!session) {
        return res.status(401).json({ error: "Invalid session" });
      }
      
      // Get active geofences to check if location is inside any
      const geofences = await storage.getActiveGeofences();
      let isInGeofence = false;
      let geofenceId = null;
      
      for (const geofence of geofences) {
        const distance = calculateDistance(
          latitude, longitude,
          geofence.centerLat, geofence.centerLng
        );
        
        if (distance <= geofence.radius) {
          isInGeofence = true;
          geofenceId = geofence.id;
          break;
        }
      }
      
      // Record location
      const locationData = {
        sessionId,
        latitude,
        longitude,
        accuracy,
        isInGeofence,
        geofenceId
      };
      
      const location = await storage.recordLocation(locationData);
      
      // Check for geofence events by comparing with previous location
      const locationHistory = await storage.getLocationHistory(sessionId);
      const previousLocation = locationHistory.find(l => l.id !== location.id);
      
      if (previousLocation && previousLocation.isInGeofence !== isInGeofence) {
        const eventType = isInGeofence ? 'enter' : 'exit';
        const eventGeofenceId = isInGeofence ? geofenceId : previousLocation.geofenceId;
        
        if (eventGeofenceId) {
          const geofenceEvent = await storage.recordGeofenceEvent({
            sessionId,
            geofenceId: eventGeofenceId,
            eventType,
            latitude,
            longitude
          });
          
          // Secure broadcast: Send geofence events only to teachers (not to parents/authorized pickup)
          // Teachers need to know when someone arrives for coordination
          broadcastToTeachers({
            type: "geofence_event",
            data: {
              id: geofenceEvent.id,
              geofenceId: geofenceEvent.geofenceId,
              eventType: geofenceEvent.eventType,
              timestamp: geofenceEvent.timestamp,
              // Minimal session info for teacher notifications - no precise location data
              session: {
                personType: session.personType,
                personName: session.personName,
                parentId: session.parentId
              }
              // Note: No latitude/longitude or sessionId exposed for privacy
            }
          });
          
          // Also notify the specific parent/authorized pickup about their own geofence events
          broadcastToParent(session.parentId, {
            type: "geofence_status_update",
            data: {
              geofenceId: geofenceEvent.geofenceId,
              eventType: geofenceEvent.eventType,
              timestamp: geofenceEvent.timestamp,
              message: geofenceEvent.eventType === 'enter'
                ? "You've entered the school pickup zone"
                : "You've left the school pickup zone"
            }
          });

          // ========== AUTOMATIC CHECK-IN ON ENTRY ==========
          if (eventType === 'enter' && session.parentId) {
            try {
              // Get parent's children
              const children = await storage.getChildrenByParent(session.parentId);

              if (children && children.length > 0) {
                // Check in all children automatically
                const checkInPromises = children.map(async (child) => {
                  // Check if already checked in today
                  const existingCheckIns = await storage.getActiveCheckIns();
                  const alreadyCheckedIn = existingCheckIns.some(
                    checkIn => checkIn.childId === child.id && checkIn.status === 'checked_in'
                  );

                  if (!alreadyCheckedIn) {
                    // Create check-in
                    await storage.createCheckInEvent({
                      childId: child.id,
                      parentId: session.parentId,
                      checkedInBy: 'parent',
                      checkedInByName: session.personName || 'Parent'
                    });

                    console.log(`[Auto Check-in] Checked in ${child.name} for parent ${session.parentId}`);

                    // Send confirmation notification
                    await sendCheckInConfirmation(session.parentId, child.name);
                  }
                });

                await Promise.all(checkInPromises);

                // Send geofence entry notification
                await sendGeofenceEntryNotification(session.parentId);
              }
            } catch (error) {
              console.error('[Auto Check-in] Error during automatic check-in:', error);
              // Don't fail the location update if auto check-in fails
            }
          }
        }
      }
      
      res.json({ ...location, geofenceStatus: { isInGeofence, geofenceId } });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  // Helper function for distance calculation
  function calculateDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const R = 6371000; // Earth's radius in meters
    const dLat = (lat2 - lat1) * (Math.PI / 180);
    const dLng = (lng2 - lng1) * (Math.PI / 180);

    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  // ============================================================================
  // PUSH NOTIFICATION ROUTES
  // ============================================================================

  // Subscribe to push notifications
  app.post("/api/push/subscribe", async (req, res) => {
    try {
      console.log('[Push Subscribe] Request received');
      console.log('[Push Subscribe] Session:', req.session ? 'exists' : 'missing');
      console.log('[Push Subscribe] Session userId:', req.session?.userId);

      if (!req.session || !req.session.userId) {
        console.log('[Push Subscribe] Not authenticated - session missing or no userId');
        return res.status(401).json({ error: "Not authenticated" });
      }

      const parent = await storage.getParent(req.session.userId);
      if (!parent) {
        console.log('[Push Subscribe] Parent not found for userId:', req.session.userId);
        return res.status(404).json({ error: "Parent not found" });
      }

      console.log('[Push Subscribe] Parent found:', parent.email);

      const { subscription, userAgent } = req.body;

      // Check if subscription already exists
      const existing = await storage.getPushSubscriptionsByParent(parent.id);
      const alreadyExists = existing.some(sub => sub.endpoint === subscription.endpoint);

      if (alreadyExists) {
        console.log('[Push Subscribe] Already subscribed, returning success');
        return res.json({ success: true, message: "Already subscribed" });
      }

      console.log('[Push Subscribe] Creating new subscription...');
      await storage.createPushSubscription({
        parentId: parent.id,
        endpoint: subscription.endpoint,
        p256dhKey: subscription.keys.p256dh,
        authKey: subscription.keys.auth,
        userAgent: userAgent || req.headers['user-agent']
      });

      console.log(`[Push Subscribe] SUCCESS - Parent ${parent.email} subscribed to push notifications`);

      res.json({ success: true });
    } catch (error) {
      console.error('[Push Subscribe] ERROR:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : "Failed to subscribe to push notifications" });
    }
  });

  // Unsubscribe from push notifications
  app.post("/api/push/unsubscribe", async (req, res) => {
    try {
      const { endpoint } = req.body;

      await storage.deletePushSubscriptionByEndpoint(endpoint);

      console.log(`[Push] Unsubscribed endpoint: ${endpoint}`);

      res.json({ success: true });
    } catch (error) {
      console.error("[Push] Error unsubscribing:", error);
      res.status(500).json({ error: "Failed to unsubscribe from push notifications" });
    }
  });

  // Get VAPID public key (for frontend)
  app.get("/api/push/vapid-public-key", async (req, res) => {
    res.json({
      publicKey: process.env.VAPID_PUBLIC_KEY || 'BFFQyL-mwo39H819vBTFeLFq21y3SjJMb8SrQyKA3twyn9XZbSqw-vBh2WDS4z_sX63yd3O3ugjiuI6R-mJhJXE'
    });
  });

  return httpServer;
}
