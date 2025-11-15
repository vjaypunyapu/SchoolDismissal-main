-- Add dismissal_time column to schools table
ALTER TABLE schools ADD COLUMN dismissal_time TEXT;

-- Set a default dismissal time of 3:00 PM for existing schools
UPDATE schools SET dismissal_time = '15:00' WHERE dismissal_time IS NULL;

-- Add comment for clarity
COMMENT ON COLUMN schools.dismissal_time IS 'School dismissal time in HH:MM 24-hour format (e.g., 15:00 for 3:00 PM)';
