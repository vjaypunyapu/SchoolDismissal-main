import { config } from "dotenv";
import { drizzle } from "drizzle-orm/node-postgres";
import pkg from "pg";
const { Pool } = pkg;
import { teachers } from "../shared/schema";
import { eq, or, isNull } from "drizzle-orm";

config();

async function fixEmptySchoolId() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });
  const db = drizzle(pool);

  try {
    console.log("🔄 Fixing teachers with empty/NULL school_id...\n");

    const florisSchoolId = "75feb99d-f418-4f30-93f0-eedfcdd9c286";

    // Get all teachers
    const allTeachers = await db.select().from(teachers);

    // Filter for empty string or null school_id
    const badTeachers = allTeachers.filter(t => !t.schoolId || t.schoolId === '');

    console.log(`Found ${badTeachers.length} teachers with empty/NULL school_id:\n`);
    badTeachers.forEach((teacher) => {
      console.log(`- ${teacher.name} (${teacher.email}) - ID: ${teacher.id}`);
    });

    if (badTeachers.length > 0) {
      console.log(`\n🔧 Updating all to Floris Elementary School...`);

      // Update each teacher individually
      for (const teacher of badTeachers) {
        await db
          .update(teachers)
          .set({ schoolId: florisSchoolId })
          .where(eq(teachers.id, teacher.id));
        console.log(`✓ Updated: ${teacher.name}`);
      }

      console.log(`\n✅ Successfully assigned ${badTeachers.length} teachers to Floris Elementary School`);
    } else {
      console.log("\n✓ No teachers with empty/NULL school_id found");
    }

    await pool.end();
  } catch (error) {
    console.error("❌ Error:", error);
    await pool.end();
    process.exit(1);
  }
}

fixEmptySchoolId();
