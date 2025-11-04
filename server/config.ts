import crypto from "crypto";
import { z } from "zod";
import dotenv from "dotenv";

// Load environment variables from .env file
dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z
    .string()
    .optional()
    .refine((value) => !value || (!Number.isNaN(Number.parseInt(value, 10)) && Number.parseInt(value, 10) > 0), {
      message: "PORT must be a positive integer if specified",
    }),
  SESSION_SECRET: z.string().optional(),
  ADMIN_EMAILS: z.string().optional(),
  DATABASE_URL: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
  APP_URL: z.string().optional(),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  const issues = parsedEnv.error.issues.map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`);
  throw new Error(`Invalid environment configuration:\n${issues.join("\n")}`);
}

const { NODE_ENV, PORT, SESSION_SECRET, ADMIN_EMAILS, DATABASE_URL, RESEND_API_KEY, EMAIL_FROM, APP_URL } = parsedEnv.data;

const normalizedAdminEmails = (ADMIN_EMAILS ?? "")
  .split(",")
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);

if (NODE_ENV === "production" && normalizedAdminEmails.length === 0) {
  throw new Error("ADMIN_EMAILS must contain at least one email address in production.");
}

let sessionSecret = SESSION_SECRET?.trim();

if (!sessionSecret || sessionSecret.length < 16) {
  if (NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be set to a secure value (at least 16 characters) in production.");
  }

  if (!sessionSecret || sessionSecret.length === 0) {
    console.warn("[config] SESSION_SECRET is not set. Generating a temporary development secret.");
  } else {
    console.warn("[config] SESSION_SECRET is shorter than recommended. Generating a stronger temporary development secret.");
  }

  sessionSecret = crypto.randomBytes(32).toString("hex");
}

if (NODE_ENV !== "production" && normalizedAdminEmails.length === 0) {
  console.warn("[config] ADMIN_EMAILS is empty. Admin login will be disabled until it is configured.");
}

const port = PORT ? Number.parseInt(PORT, 10) : 5000;

const databaseUrl = DATABASE_URL?.trim();

if (NODE_ENV === "production" && (!databaseUrl || databaseUrl.length === 0)) {
  throw new Error("DATABASE_URL must be set in production.");
}

if (!databaseUrl) {
  console.warn("[config] DATABASE_URL is not set. Falling back to in-memory storage.");
}

export const config = {
  nodeEnv: NODE_ENV,
  port,
  sessionSecret,
  adminEmails: normalizedAdminEmails,
  isProduction: NODE_ENV === "production",
  databaseUrl,
  resendApiKey: RESEND_API_KEY?.trim(),
  emailFrom: EMAIL_FROM?.trim() || 'School Dismissal <noreply@yourdomain.com>',
  appUrl: APP_URL?.trim() || 'http://localhost:5001',
};

export type AppConfig = typeof config;
