-- Migration: Add authorized person accounts system
-- This creates a proper account system for authorized pickup persons

-- Create authorized_persons table (people who can pick up children)
CREATE TABLE IF NOT EXISTS authorized_persons (
  id VARCHAR PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  phone TEXT,
  password_hash TEXT,
  activation_token TEXT,
  is_active BOOLEAN NOT NULL DEFAULT false,
  activated_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Create index on email for faster lookups
CREATE INDEX IF NOT EXISTS idx_authorized_persons_email ON authorized_persons(email);

-- Alter authorized_pickup_persons table to link to authorized_persons
-- First, add the new column
ALTER TABLE authorized_pickup_persons ADD COLUMN IF NOT EXISTS authorized_person_id VARCHAR;

-- Add child_id to specify which child they can pick up
ALTER TABLE authorized_pickup_persons ADD COLUMN IF NOT EXISTS child_id VARCHAR;

-- Add expiration for verification codes
ALTER TABLE authorized_pickup_persons ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP;

-- Add used_at to track when code was used
ALTER TABLE authorized_pickup_persons ADD COLUMN IF NOT EXISTS used_at TIMESTAMP;

-- Add foreign key constraints
ALTER TABLE authorized_pickup_persons
  ADD CONSTRAINT fk_authorized_person
  FOREIGN KEY (authorized_person_id)
  REFERENCES authorized_persons(id)
  ON DELETE CASCADE;

ALTER TABLE authorized_pickup_persons
  ADD CONSTRAINT fk_child
  FOREIGN KEY (child_id)
  REFERENCES children(id)
  ON DELETE CASCADE;

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_authorized_pickup_person_id ON authorized_pickup_persons(authorized_person_id);
CREATE INDEX IF NOT EXISTS idx_authorized_pickup_child_id ON authorized_pickup_persons(child_id);
CREATE INDEX IF NOT EXISTS idx_authorized_pickup_parent_id ON authorized_pickup_persons(parent_id);
