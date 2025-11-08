import pg from "pg";
import dotenv from "dotenv";

dotenv.config();

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error("ERROR: DATABASE_URL environment variable is not set");
  process.exit(1);
}

async function seedAdmin() {
  const client = new pg.Client({ connectionString: DATABASE_URL });

  try {
    console.log("Connecting to database...");
    await client.connect();
    console.log("Connected successfully");

    console.log("Creating initial County Super Admin...");

    const result = await client.query(`
      INSERT INTO admins (id, email, name, role, school_id, is_super_admin, is_county_super_admin, created_at)
      VALUES (
        gen_random_uuid(),
        'admin@techjinc.com',
        'County Admin',
        'admin',
        NULL,
        false,
        true,
        NOW()
      )
      ON CONFLICT (email) DO NOTHING
      RETURNING *;
    `);

    if (result.rows.length > 0) {
      console.log("✓ Admin created successfully:");
      console.log("  Email:", result.rows[0].email);
      console.log("  Name:", result.rows[0].name);
      console.log("  County Super Admin:", result.rows[0].is_county_super_admin);
    } else {
      console.log("✓ Admin already exists with email: admin@techjinc.com");
    }

    await client.end();
    process.exit(0);
  } catch (error) {
    console.error("Error creating admin:", error);
    await client.end().catch(() => {});
    process.exit(1);
  }
}

seedAdmin();
