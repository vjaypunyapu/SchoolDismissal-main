-- Add schoolId column to children table
ALTER TABLE children ADD COLUMN school_id VARCHAR;

-- Update the column to be NOT NULL after setting a default value
-- First, set all existing children to a default school (you may need to adjust this)
-- For now, we'll leave it nullable until we have school data populated
-- ALTER TABLE children ALTER COLUMN school_id SET NOT NULL;
