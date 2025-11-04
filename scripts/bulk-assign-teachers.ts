import { config } from "dotenv";
import { drizzle } from "drizzle-orm/node-postgres";
import pkg from "pg";
const { Pool } = pkg;
import { teachers } from "../shared/schema";
import { isNull } from "drizzle-orm";

config();

async function bulkAssignTeachers() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });
  const db = drizzle(pool);

  try {
    console.log("🔄 Bulk assigning teachers with NULL school_id to Floris Elementary School...\n");

    const florisSchoolId = "75feb99d-f418-4f30-93f0-eedfcdd9c286";

    // Get all teachers with NULL school_id
    const nullTeachers = await db
      .select()
      .from(teachers)
      .where(isNull(teachers.schoolId));

    console.log(`Found ${nullTeachers.length} teachers with NULL school_id:\n`);

    nullTeachers.forEach((teacher, index) => {
      console.log(`${index + 1}. ${teacher.name} (${teacher.email})`);
    });

    // Update all NULL teachers to Floris Elementary School
    const result = await db
      .update(teachers)
      .set({ schoolId: florisSchoolId })
      .where(isNull(teachers.schoolId))
      .returning();

    console.log(`\n✅ Successfully assigned ${result.length} teachers to Floris Elementary School`);

    // Verify the update
    const remainingNull = await db
      .select()
      .from(teachers)
      .where(isNull(teachers.schoolId));

    console.log(`\n✓ Remaining teachers with NULL school_id: ${remainingNull.length}`);

    await pool.end();
    process.exit(0);
  } catch (error) {
    console.error("❌ Error:", error);
    await pool.end();
    process.exit(1);
  }
}

bulkAssignTeachers();
