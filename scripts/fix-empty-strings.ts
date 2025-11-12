import pg from "pg";

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error("DATABASE_URL not set");
  process.exit(1);
}

async function fixEmptyStrings() {
  const client = new pg.Client({ connectionString: DATABASE_URL });

  try {
    console.log("Connecting to database...");
    await client.connect();
    console.log("Connected\n");

    // Check for empty strings in admins
    console.log("=== CHECKING ADMINS FOR EMPTY STRING school_id ===");
    const adminsCheck = await client.query(`
      SELECT id, name, email, school_id, LENGTH(school_id) as len
      FROM admins
      WHERE school_id = ''
    `);
    console.log(`Found ${adminsCheck.rowCount} admins with empty string school_id`);
    if (adminsCheck.rowCount && adminsCheck.rowCount > 0) {
      adminsCheck.rows.forEach(row => {
        console.log(`  - ${row.name} (${row.email}): school_id='${row.school_id}' length=${row.len}`);
      });
    }

    // Check for empty strings in teachers
    console.log("\n=== CHECKING TEACHERS FOR EMPTY STRING school_id ===");
    const teachersCheck = await client.query(`
      SELECT id, name, email, school_id, LENGTH(school_id) as len
      FROM teachers
      WHERE school_id = ''
    `);
    console.log(`Found ${teachersCheck.rowCount} teachers with empty string school_id`);
    if (teachersCheck.rowCount && teachersCheck.rowCount > 0) {
      teachersCheck.rows.forEach(row => {
        console.log(`  - ${row.name} (${row.email}): school_id='${row.school_id}' length=${row.len}`);
      });
    }

    // Fix empty strings in admins (set to NULL for county admins)
    console.log("\n=== FIXING EMPTY STRINGS IN ADMINS ===");
    const adminsUpdate = await client.query(`
      UPDATE admins
      SET school_id = NULL
      WHERE school_id = '' AND is_county_super_admin = true
      RETURNING id, name, email
    `);
    console.log(`Updated ${adminsUpdate.rowCount} county admin(s) to NULL`);

    // Fix empty strings in teachers (these are bugs, delete them)
    console.log("\n=== FIXING EMPTY STRINGS IN TEACHERS ===");
    const teachersDelete = await client.query(`
      DELETE FROM teachers
      WHERE school_id = '' OR school_id IS NULL
      RETURNING id, name, email
    `);
    console.log(`Deleted ${teachersDelete.rowCount} teacher(s) with invalid school_id`);
    if (teachersDelete.rowCount && teachersDelete.rowCount > 0) {
      teachersDelete.rows.forEach(row => {
        console.log(`  - Deleted: ${row.name} (${row.email})`);
      });
    }

    await client.end();
    process.exit(0);
  } catch (error) {
    console.error("Error:", error);
    await client.end().catch(() => {});
    process.exit(1);
  }
}

fixEmptyStrings();
