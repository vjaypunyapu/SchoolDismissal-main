import pg from "pg";

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error("DATABASE_URL not set");
  process.exit(1);
}

async function testGetAdmin() {
  const client = new pg.Client({ connectionString: DATABASE_URL });

  try {
    console.log("Connecting to production database...");
    await client.connect();
    console.log("Connected successfully\n");

    // Query the admin directly from database
    const result = await client.query(`
      SELECT *
      FROM admins
      WHERE email = 'pavanijavvadi@techjinc.com'
    `);

    if (result.rowCount && result.rowCount > 0) {
      const admin = result.rows[0];
      console.log("=== Direct Database Query Result ===");
      console.log(JSON.stringify(admin, null, 2));
      console.log("\n=== school_id Field Analysis ===");
      console.log(`school_id value: "${admin.school_id}"`);
      console.log(`school_id type: ${typeof admin.school_id}`);
      console.log(`school_id length: ${admin.school_id?.length || 0}`);
      console.log(`school_id is null: ${admin.school_id === null}`);
      console.log(`school_id is undefined: ${admin.school_id === undefined}`);
      console.log(`school_id is empty string: ${admin.school_id === ""}`);
      console.log(`school_id is UUID: ${admin.school_id?.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/) ? 'YES' : 'NO'}`);
    } else {
      console.log("Admin not found");
    }

    await client.end();
    process.exit(0);
  } catch (error) {
    console.error("Error:", error);
    await client.end().catch(() => {});
    process.exit(1);
  }
}

testGetAdmin();
