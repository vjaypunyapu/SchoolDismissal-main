import pg from "pg";
import dotenv from "dotenv";

dotenv.config();

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error("ERROR: DATABASE_URL environment variable is not set");
  process.exit(1);
}

async function checkData() {
  const client = new pg.Client({ connectionString: DATABASE_URL });

  try {
    console.log("Connecting to database...");
    await client.connect();
    console.log("Connected successfully\n");

    // Check children count
    const childrenCount = await client.query(`SELECT COUNT(*) as count FROM children`);
    console.log(`=== Children in Database: ${childrenCount.rows[0].count} ===\n`);

    if (parseInt(childrenCount.rows[0].count) > 0) {
      const children = await client.query(`
        SELECT name, car_number, teacher_name, grade
        FROM children
        ORDER BY name
        LIMIT 10
      `);

      console.log("Recent children:");
      children.rows.forEach((child, idx) => {
        console.log(`  ${idx + 1}. ${child.name} - Car: ${child.car_number}, Grade: ${child.grade || 'N/A'}`);
      });
    } else {
      console.log("✗ NO children found!");
      console.log("Children are NOT being saved to the database.");
      console.log("You will need to add them every time.");
    }

    // Check parents count
    const parentsCount = await client.query(`SELECT COUNT(*) as count FROM parents`);
    console.log(`\n=== Parents in Database: ${parentsCount.rows[0].count} ===\n`);

    if (parseInt(parentsCount.rows[0].count) > 0) {
      const parents = await client.query(`
        SELECT name, email, is_active
        FROM parents
        ORDER BY name
        LIMIT 5
      `);

      console.log("Recent parents:");
      parents.rows.forEach((parent, idx) => {
        console.log(`  ${idx + 1}. ${parent.name} (${parent.email}) - Active: ${parent.is_active}`);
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

checkData();
