import pg from "pg";
import dotenv from "dotenv";

dotenv.config();

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error("ERROR: DATABASE_URL environment variable is not set");
  process.exit(1);
}

async function checkChildren() {
  const client = new pg.Client({ connectionString: DATABASE_URL });

  try {
    console.log("Connecting to database...");
    await client.connect();
    console.log("Connected successfully\n");

    // Check children
    const childrenResult = await client.query(`
      SELECT id, name, parent_id, car_number, teacher_name, grade, created_at
      FROM children
      ORDER BY created_at DESC
      LIMIT 10
    `);

    console.log(`=== Children in Database (${childrenResult.rowCount} total) ===`);
    if (childrenResult.rowCount > 0) {
      childrenResult.rows.forEach((child, index) => {
        console.log(`\n${index + 1}. ${child.name}`);
        console.log(`   ID: ${child.id}`);
        console.log(`   Parent ID: ${child.parent_id}`);
        console.log(`   Car Number: ${child.car_number}`);
        console.log(`   Teacher: ${child.teacher_name}`);
        console.log(`   Grade: ${child.grade}`);
        console.log(`   Created: ${child.created_at}`);
      });
    } else {
      console.log("No children found in database");
    }

    // Check parents
    console.log("\n\n=== Parents in Database ===");
    const parentsResult = await client.query(`
      SELECT id, name, email, phone, is_active, created_at
      FROM parents
      ORDER BY created_at DESC
      LIMIT 10
    `);

    if (parentsResult.rowCount > 0) {
      parentsResult.rows.forEach((parent, index) => {
        console.log(`\n${index + 1}. ${parent.name} (${parent.email})`);
        console.log(`   ID: ${parent.id}`);
        console.log(`   Phone: ${parent.phone}`);
        console.log(`   Active: ${parent.is_active}`);
        console.log(`   Created: ${parent.created_at}`);
      });
    } else {
      console.log("No parents found in database");
    }

    await client.end();
    process.exit(0);
  } catch (error) {
    console.error("Error:", error);
    await client.end().catch(() => {});
    process.exit(1);
  }
}

checkChildren();
