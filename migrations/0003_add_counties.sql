-- Migration: Add counties support for multi-county architecture
-- Purpose: Allow multiple counties to use the platform, each with their own schools
-- Schema: counties table + countyId foreign keys in schools and admins tables

-- Create counties table
CREATE TABLE IF NOT EXISTS counties (
  id VARCHAR PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  state TEXT NOT NULL,
  contact_email TEXT,
  contact_phone TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Add countyId to schools table (nullable - schools can exist without a county)
ALTER TABLE schools ADD COLUMN IF NOT EXISTS county_id VARCHAR;

-- Add countyId to admins table (nullable - platform admins don't belong to a county)
ALTER TABLE admins ADD COLUMN IF NOT EXISTS county_id VARCHAR;

-- Create indices for performance on foreign key columns
CREATE INDEX IF NOT EXISTS idx_schools_county_id ON schools(county_id);
CREATE INDEX IF NOT EXISTS idx_admins_county_id ON admins(county_id);

-- Add index on county name for faster lookups
CREATE INDEX IF NOT EXISTS idx_counties_name ON counties(name);

-- Add index on county state for filtering by state
CREATE INDEX IF NOT EXISTS idx_counties_state ON counties(state);

-- Comments for documentation
COMMENT ON TABLE counties IS 'Counties that use the dismissal platform - each county can have multiple schools';
COMMENT ON COLUMN schools.county_id IS 'References the county this school belongs to - null for schools not associated with a county';
COMMENT ON COLUMN admins.county_id IS 'References the county this admin manages - null for platform admins who manage all counties';
COMMENT ON COLUMN admins.role IS 'Admin role: platform_admin (manages all), county_admin (manages one county), school_admin (manages one school), admin (general)';
