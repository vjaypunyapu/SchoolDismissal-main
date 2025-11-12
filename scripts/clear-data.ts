import pg from "pg";
import dotenv from "dotenv";

dotenv.config();

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error("ERROR: DATABASE_URL environment variable is not set");
  process.exit(1);
}

async function clearData() {
  const client = new pg.Client({ connectionString: DATABASE_URL });

  try {
    console.log("Connecting to database...");
    await client.connect();
    console.log("Connected successfully");

    console.log("\n=== Starting data cleanup ===\n");

    // Delete check-in events (references children)
    console.log("Deleting check-in events...");
    const checkInsResult = await client.query(`DELETE FROM check_in_events WHERE 1=1 RETURNING id`);
    console.log(`✓ Deleted ${checkInsResult.rowCount} check-in events`);

    // Delete authorized pickup persons (references parents)
    console.log("Deleting authorized pickup persons...");
    const pickupResult = await client.query(`DELETE FROM authorized_pickup_persons WHERE 1=1 RETURNING id`);
    console.log(`✓ Deleted ${pickupResult.rowCount} authorized pickup persons`);

    // Delete children (references parents)
    console.log("Deleting children...");
    const childrenResult = await client.query(`DELETE FROM children WHERE 1=1 RETURNING id`);
    console.log(`✓ Deleted ${childrenResult.rowCount} children`);

    // Delete parents
    console.log("Deleting all parents...");
    const parentsResult = await client.query(`DELETE FROM parents WHERE 1=1 RETURNING id`);
    console.log(`✓ Deleted ${parentsResult.rowCount} parents`);

    // Delete teachers
    console.log("Deleting all teachers...");
    const teachersResult = await client.query(`DELETE FROM teachers WHERE 1=1 RETURNING id`);
    console.log(`✓ Deleted ${teachersResult.rowCount} teachers`);

    // Delete admins EXCEPT admin@techjinc.com
    console.log("Deleting admins (except admin@techjinc.com)...");
    const adminsResult = await client.query(`
      DELETE FROM admins
      WHERE email != 'admin@techjinc.com'
      RETURNING id, email
    `);
    console.log(`✓ Deleted ${adminsResult.rowCount} admins`);
    if (adminsResult.rowCount > 0) {
      adminsResult.rows.forEach(row => {
        console.log(`  - ${row.email}`);
      });
    }

    // Delete location tracking data
    console.log("Deleting location tracking data...");
    const locationResult = await client.query(`DELETE FROM location_tracking WHERE 1=1 RETURNING id`);
    console.log(`✓ Deleted ${locationResult.rowCount} location records`);

    // Delete geofence events
    console.log("Deleting geofence events...");
    const geofenceEventsResult = await client.query(`DELETE FROM geofence_events WHERE 1=1 RETURNING id`);
    console.log(`✓ Deleted ${geofenceEventsResult.rowCount} geofence events`);

    // Verify admin@techjinc.com still exists
    console.log("\n=== Verifying admin account ===");
    const adminCheck = await client.query(`
      SELECT email, name, is_active, is_county_super_admin
      FROM admins
      WHERE email = 'admin@techjinc.com'
    `);

    if (adminCheck.rows.length > 0) {
      console.log("✓ Admin account preserved:");
      console.log(`  Email: ${adminCheck.rows[0].email}`);
      console.log(`  Name: ${adminCheck.rows[0].name}`);
      console.log(`  Active: ${adminCheck.rows[0].is_active}`);
      console.log(`  County Super Admin: ${adminCheck.rows[0].is_county_super_admin}`);
    } else {
      console.error("✗ WARNING: Admin account not found!");
    }

    console.log("\n=== Data cleanup completed successfully! ===\n");

    await client.end();
    process.exit(0);
  } catch (error) {
    console.error("Error clearing data:", error);
    await client.end().catch(() => {});
    process.exit(1);
  }
}

clearData();
