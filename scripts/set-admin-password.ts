import pg from "pg";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";

dotenv.config();

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error("ERROR: DATABASE_URL environment variable is not set");
  process.exit(1);
}

async function setAdminPassword() {
  const client = new pg.Client({ connectionString: DATABASE_URL });

  try {
    console.log("Connecting to database...");
    await client.connect();
    console.log("Connected successfully");

    const password = "Admin123!";
    const passwordHash = await bcrypt.hash(password, 12);

    const result = await client.query(
      `
      UPDATE admins
      SET password_hash = $1,
          is_active = true,
          activated_at = NOW()
      WHERE email = 'admin@techjinc.com'
      RETURNING email, is_active;
    `,
      [passwordHash]
    );

    if (result.rows.length > 0) {
      console.log("\n✓ Admin account activated successfully!");
      console.log("  Email:", result.rows[0].email);
      console.log("  Password: Admin123!");
      console.log("  Active:", result.rows[0].is_active);
    } else {
      console.log("✗ Admin account not found");
    }

    await client.end();
    process.exit(0);
  } catch (error) {
    console.error("Error setting admin password:", error);
    await client.end().catch(() => {});
    process.exit(1);
  }
}

setAdminPassword();
