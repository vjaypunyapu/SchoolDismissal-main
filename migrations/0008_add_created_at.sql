-- Add missing created_at columns to all tables that need them
ALTER TABLE "parents" ADD COLUMN IF NOT EXISTS "created_at" timestamp DEFAULT CURRENT_TIMESTAMP NOT NULL;
ALTER TABLE "teachers" ADD COLUMN IF NOT EXISTS "created_at" timestamp DEFAULT CURRENT_TIMESTAMP NOT NULL;
ALTER TABLE "admins" ADD COLUMN IF NOT EXISTS "created_at" timestamp DEFAULT CURRENT_TIMESTAMP NOT NULL;
