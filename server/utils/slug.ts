/**
 * Generate a URL-friendly slug from a school name
 *
 * Examples:
 * "Floris Elementary School" → "floris-elementary-school"
 * "St. Mary's Academy" → "st-marys-academy"
 * "School #123" → "school-123"
 */
export function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^\w\s-]/g, '') // Remove special characters except spaces and hyphens
    .replace(/\s+/g, '-')     // Replace spaces with hyphens
    .replace(/-+/g, '-')      // Replace multiple hyphens with single hyphen
    .replace(/^-+|-+$/g, ''); // Trim hyphens from start and end
}

/**
 * Ensure slug uniqueness by appending a number if needed
 *
 * @param baseSlug - The base slug to check
 * @param existingSlugs - Array of already existing slugs
 * @returns A unique slug
 */
export function ensureUniqueSlug(baseSlug: string, existingSlugs: string[]): string {
  let slug = baseSlug;
  let counter = 1;

  while (existingSlugs.includes(slug)) {
    slug = `${baseSlug}-${counter}`;
    counter++;
  }

  return slug;
}
