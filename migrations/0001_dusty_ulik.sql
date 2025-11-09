CREATE TABLE "schools" (
	"id" varchar PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"address" text,
	"city" text,
	"state" text,
	"zip_code" text,
	"phone_number" text,
	"email" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updated_at" timestamp DEFAULT CURRENT_TIMESTAMP NOT NULL,
	CONSTRAINT "schools_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "admins" ADD COLUMN "password_hash" text;--> statement-breakpoint
ALTER TABLE "admins" ADD COLUMN "activation_token" text;--> statement-breakpoint
ALTER TABLE "admins" ADD COLUMN "is_active" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "admins" ADD COLUMN "activated_at" timestamp;--> statement-breakpoint
ALTER TABLE "admins" ADD COLUMN "school_id" varchar;--> statement-breakpoint
ALTER TABLE "admins" ADD COLUMN "is_county_super_admin" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "parents" ADD COLUMN "password_hash" text;--> statement-breakpoint
ALTER TABLE "parents" ADD COLUMN "activation_token" text;--> statement-breakpoint
ALTER TABLE "parents" ADD COLUMN "is_active" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "parents" ADD COLUMN "activated_at" timestamp;--> statement-breakpoint
ALTER TABLE "parents" ADD COLUMN "created_at" timestamp DEFAULT CURRENT_TIMESTAMP NOT NULL;--> statement-breakpoint
ALTER TABLE "pickup_zones" ADD COLUMN "center_lat" real;--> statement-breakpoint
ALTER TABLE "pickup_zones" ADD COLUMN "center_lng" real;--> statement-breakpoint
ALTER TABLE "pickup_zones" ADD COLUMN "radius" real DEFAULT 50;--> statement-breakpoint
ALTER TABLE "teachers" ADD COLUMN "password_hash" text;--> statement-breakpoint
ALTER TABLE "teachers" ADD COLUMN "activation_token" text;--> statement-breakpoint
ALTER TABLE "teachers" ADD COLUMN "is_active" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "teachers" ADD COLUMN "activated_at" timestamp;--> statement-breakpoint
ALTER TABLE "teachers" ADD COLUMN "school_id" varchar NOT NULL;--> statement-breakpoint
ALTER TABLE "teachers" ADD COLUMN "created_at" timestamp DEFAULT CURRENT_TIMESTAMP NOT NULL;