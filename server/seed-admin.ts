import pg from "pg";
import bcrypt from "bcryptjs";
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

    console.log("Creating/Activating County Super Admin...");

    const password = "Admin123!";
    const passwordHash = await bcrypt.hash(password, 12);

    // First try to insert, if exists update with password
    const result = await client.query(`
      INSERT INTO admins (id, email, name, role, school_id, is_super_admin, is_county_super_admin, password_hash, is_active, activated_at, created_at)
      VALUES (
        gen_random_uuid(),
        'admin@techjinc.com',
        'County Admin',
        'admin',
        NULL,
        false,
        true,
        $1,
        true,
        NOW(),
        NOW()
      )
      ON CONFLICT (email) DO UPDATE SET
        password_hash = $1,
        is_active = true,
        activated_at = NOW()
      RETURNING *;
    `, [passwordHash]);

    if (result.rows.length > 0) {
      console.log("\n✓ Admin account ready!");
      console.log("  Email: admin@techjinc.com");
      console.log("  Password: Admin123!");
      console.log("  County Super Admin:", result.rows[0].is_county_super_admin);
      console.log("  Active:", result.rows[0].is_active);
    }

    await client.end();
    process.exit(0);
  } catch (error) {
    console.error("Error setting up admin:", error);
    await client.end().catch(() => {});
    process.exit(1);
  }
}

seedAdmin();
