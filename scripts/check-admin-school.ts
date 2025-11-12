import pg from "pg";
import dotenv from "dotenv";

dotenv.config();

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error("ERROR: DATABASE_URL environment variable is not set");
  process.exit(1);
}

async function checkAdminSchool() {
  const client = new pg.Client({ connectionString: DATABASE_URL });

  try {
    console.log("Connecting to database...");
    await client.connect();
    console.log("Connected successfully\n");

    // Check all admins
    console.log("=== ALL ADMINS ===");
    const admins = await client.query(`
      SELECT id, email, name, school_id, is_super_admin, is_county_super_admin, is_active
      FROM admins
      ORDER BY is_county_super_admin DESC, is_super_admin DESC
    `);

    admins.rows.forEach((admin, idx) => {
      console.log(`\n${idx + 1}. ${admin.name} (${admin.email})`);
      console.log(`   School ID: ${admin.school_id || 'NULL'}`);
      console.log(`   County Super Admin: ${admin.is_county_super_admin}`);
      console.log(`   School Super Admin: ${admin.is_super_admin}`);
      console.log(`   Active: ${admin.is_active}`);
    });

    // Check all teachers
    console.log("\n\n=== ALL TEACHERS ===");
    const teachers = await client.query(`
      SELECT id, email, name, school_id, is_active
      FROM teachers
      ORDER BY school_id, name
    `);

    if (teachers.rowCount > 0) {
      teachers.rows.forEach((teacher, idx) => {
        console.log(`\n${idx + 1}. ${teacher.name} (${teacher.email})`);
        console.log(`   School ID: ${teacher.school_id || 'NULL'}`);
        console.log(`   Active: ${teacher.is_active}`);
      });
    } else {
      console.log("No teachers found");
    }

    // Check all schools
    console.log("\n\n=== ALL SCHOOLS ===");
    const schools = await client.query(`
      SELECT id, name, slug
      FROM schools
      ORDER BY name
    `);

    if (schools.rowCount > 0) {
      schools.rows.forEach((school, idx) => {
        console.log(`\n${idx + 1}. ${school.name}`);
        console.log(`   ID: ${school.id}`);
        console.log(`   Slug: ${school.slug}`);
      });
    } else {
      console.log("No schools found");
    }

    await client.end();
    process.exit(0);
  } catch (error) {
    console.error("Error:", error);
    await client.end().catch(() => {});
    process.exit(1);
  }
}

checkAdminSchool();
