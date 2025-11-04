-- Add schools table
CREATE TABLE IF NOT EXISTS schools (
  id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  address text,
  city text,
  state text,
  zip_code text,
  phone_number text,
  email text,
  is_active boolean DEFAULT true NOT NULL,
  created_at timestamp DEFAULT CURRENT_TIMESTAMP NOT NULL,
  updated_at timestamp DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- Add school_id and is_county_super_admin columns to admins table
ALTER TABLE admins ADD COLUMN IF NOT EXISTS school_id varchar;
ALTER TABLE admins ADD COLUMN IF NOT EXISTS is_county_super_admin boolean DEFAULT false NOT NULL;

-- Add school_id column to teachers table
ALTER TABLE teachers ADD COLUMN IF NOT EXISTS school_id varchar;

-- Create a default school for existing data
INSERT INTO schools (id, name, address, is_active)
VALUES ('default-school-id', 'Default School', 'To be configured', true)
ON CONFLICT DO NOTHING;

-- Assign existing teachers to the default school (if schoolId is NULL)
UPDATE teachers
SET school_id = 'default-school-id'
WHERE school_id IS NULL;

-- Assign existing admins to the default school (if schoolId is NULL and not county super admin)
UPDATE admins
SET school_id = 'default-school-id'
WHERE school_id IS NULL AND is_county_super_admin = false;

-- Comment: County super admins will have NULL school_id
-- School super admins and regular admins will have a school_id
