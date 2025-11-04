-- Add is_super_admin column to admins table
ALTER TABLE admins ADD COLUMN IF NOT EXISTS is_super_admin boolean DEFAULT false NOT NULL;

-- Create school_customizations table
CREATE TABLE IF NOT EXISTS school_customizations (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_name" text DEFAULT 'School Dismissal System' NOT NULL,
	"school_logo" text,
	"primary_color" text DEFAULT '#3b82f6' NOT NULL,
	"secondary_color" text DEFAULT '#10b981' NOT NULL,
	"accent_color" text DEFAULT '#f59e0b' NOT NULL,
	"timezone" text DEFAULT 'America/New_York' NOT NULL,
	"contact_email" text,
	"contact_phone" text,
	"address" text,
	"dismissal_start_time" text DEFAULT '14:30',
	"dismissal_end_time" text DEFAULT '15:30',
	"max_wait_time_minutes" real DEFAULT 30,
	"enable_geofencing" boolean DEFAULT true NOT NULL,
	"enable_sms_notifications" boolean DEFAULT false NOT NULL,
	"updated_by" varchar,
	"updated_at" timestamp DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"created_at" timestamp DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- Insert default school customization if none exists
INSERT INTO school_customizations (school_name)
SELECT 'School Dismissal System'
WHERE NOT EXISTS (SELECT 1 FROM school_customizations LIMIT 1);
