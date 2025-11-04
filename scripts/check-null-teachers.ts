import pg from 'pg';
import { config } from 'dotenv';

config();

const { Pool } = pg;

async function checkNullTeachers() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });

  try {
    const result = await pool.query(`
      SELECT
        id,
        email,
        name,
        school_id
      FROM teachers
      WHERE school_id IS NULL
    `);

    console.log(`Found ${result.rows.length} teachers with NULL school_id:\n`);
    result.rows.forEach((teacher) => {
      console.log(`- ${teacher.name} (${teacher.email}) - ID: ${teacher.id}`);
    });

    // Now update them
    if (result.rows.length > 0) {
      const updateResult = await pool.query(`
        UPDATE teachers
        SET school_id = $1
        WHERE school_id IS NULL
        RETURNING id, name, email
      `, ['75feb99d-f418-4f30-93f0-eedfcdd9c286']);

      console.log(`\n✅ Updated ${updateResult.rows.length} teachers:`);
      updateResult.rows.forEach((teacher) => {
        console.log(`- ${teacher.name} (${teacher.email})`);
      });
    }

    await pool.end();
  } catch (error) {
    console.error('❌ Error:', error);
    await pool.end();
    process.exit(1);
  }
}

checkNullTeachers();
