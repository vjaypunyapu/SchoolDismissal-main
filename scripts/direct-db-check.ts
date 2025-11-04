import { config } from "dotenv";
import { drizzle } from "drizzle-orm/node-postgres";
import pkg from "pg";
const { Pool } = pkg;
import { teachers } from "../shared/schema";

config();

async function checkDatabase() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });
  const db = drizzle(pool);

  try {
    console.log("Checking database...\n");

    // Get ALL teachers with drizzle
    const allTeachers = await db.select().from(teachers);

    console.log(`Total teachers in database: ${allTeachers.length}\n`);

    allTeachers.forEach((teacher, i) => {
      console.log(`${i + 1}. ${teacher.name} (${teacher.email})`);
      console.log(`   School ID: ${teacher.schoolId === null ? 'IS NULL' : teacher.schoolId}`);
      console.log(`   Type of school_id: ${typeof teacher.schoolId}`);
      console.log('');
    });

    const nullCount = allTeachers.filter(t => t.schoolId === null).length;
    console.log(`Teachers with NULL school_id: ${nullCount}`);

    await pool.end();
  } catch (error) {
    console.error("❌ Error:", error);
    await pool.end();
    process.exit(1);
  }
}

checkDatabase();
