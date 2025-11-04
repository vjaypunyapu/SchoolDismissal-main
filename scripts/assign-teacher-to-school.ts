import pg from 'pg';
import { config } from '../server/config';

const { Pool } = pg;

async function assignTeacherToSchool() {
  const teacherEmail = process.argv[2];
  const schoolId = process.argv[3];

  if (!teacherEmail || !schoolId) {
    console.error('Usage: npx tsx scripts/assign-teacher-to-school.ts <teacher-email> <school-id>');
    console.error('Example: npx tsx scripts/assign-teacher-to-school.ts teacher@school.edu 75feb99d-f418-4f30-93f0-eedfcdd9c286');
    process.exit(1);
  }

  if (!config.databaseUrl) {
    console.error('DATABASE_URL not set');
    process.exit(1);
  }

  const pool = new Pool({ connectionString: config.databaseUrl });

  try {
    // Check if teacher exists
    const teacherResult = await pool.query(
      'SELECT * FROM teachers WHERE LOWER(email) = LOWER($1)',
      [teacherEmail]
    );

    if (teacherResult.rows.length === 0) {
      console.error(`❌ Teacher with email ${teacherEmail} not found`);
      process.exit(1);
    }

    // Check if school exists
    const schoolResult = await pool.query(
      'SELECT * FROM schools WHERE id = $1',
      [schoolId]
    );

    if (schoolResult.rows.length === 0) {
      console.error(`❌ School with ID ${schoolId} not found`);
      process.exit(1);
    }

    const teacher = teacherResult.rows[0];
    const school = schoolResult.rows[0];

    console.log(`\n📝 Assigning teacher to school:`);
    console.log(`   Teacher: ${teacher.name} (${teacher.email})`);
    console.log(`   Current School ID: ${teacher.school_id || 'NULL'}`);
    console.log(`   New School: ${school.name} (${school.id})\n`);

    // Update teacher's school_id
    await pool.query(
      'UPDATE teachers SET school_id = $1 WHERE id = $2',
      [schoolId, teacher.id]
    );

    console.log('✅ Teacher successfully assigned to school!\n');
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

assignTeacherToSchool();
