import pg from "pg";

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error("DATABASE_URL not set");
  process.exit(1);
}

async function fixAdmin() {
  const client = new pg.Client({ connectionString: DATABASE_URL });

  try {
    console.log("Connecting to database...");
    await client.connect();
    console.log("Connected\n");

    // Check current state
    const before = await client.query(`
      SELECT id, name, email, school_id, is_super_admin, is_county_super_admin
      FROM admins
      WHERE email = 'pavanijavvadi@techjinc.com'
    `);
    
    console.log("BEFORE UPDATE:");
    console.log(JSON.stringify(before.rows[0], null, 2));

    // Fix the school_id
    await client.query(`
      UPDATE admins
      SET school_id = '7088209f-5f38-4a88-88ce-113c31738b97'
      WHERE email = 'pavanijavvadi@techjinc.com'
    `);

    // Verify
    const after = await client.query(`
      SELECT id, name, email, school_id, is_super_admin, is_county_super_admin
      FROM admins
      WHERE email = 'pavanijavvadi@techjinc.com'
    `);

    console.log("\nAFTER UPDATE:");
    console.log(JSON.stringify(after.rows[0], null, 2));

    await client.end();
    process.exit(0);
  } catch (error) {
    console.error("Error:", error);
    await client.end().catch(() => {});
    process.exit(1);
  }
}

fixAdmin();
