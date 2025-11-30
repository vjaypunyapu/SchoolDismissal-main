-- Fix missing columns in authorized_pickup_persons table
-- This ensures the columns exist even if the previous migration didn't work

-- Add columns if they don't exist
ALTER TABLE authorized_pickup_persons
ADD COLUMN IF NOT EXISTS authorized_person_id VARCHAR;

ALTER TABLE authorized_pickup_persons
ADD COLUMN IF NOT EXISTS child_id VARCHAR;

ALTER TABLE authorized_pickup_persons
ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP;

ALTER TABLE authorized_pickup_persons
ADD COLUMN IF NOT EXISTS used_at TIMESTAMP;

-- Verify columns exist
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'authorized_pickup_persons'
ORDER BY ordinal_position;
