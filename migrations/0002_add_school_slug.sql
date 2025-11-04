-- Add slug column to schools table
ALTER TABLE schools ADD COLUMN IF NOT EXISTS slug TEXT;

-- Create a unique index on slug
CREATE UNIQUE INDEX IF NOT EXISTS schools_slug_idx ON schools(slug);

-- Generate slugs for existing schools (convert name to lowercase, replace spaces with hyphens)
UPDATE schools
SET slug = LOWER(REGEXP_REPLACE(REGEXP_REPLACE(name, '[^a-zA-Z0-9\s-]', '', 'g'), '\s+', '-', 'g'))
WHERE slug IS NULL;

-- Make slug NOT NULL after populating existing records
ALTER TABLE schools ALTER COLUMN slug SET NOT NULL;
