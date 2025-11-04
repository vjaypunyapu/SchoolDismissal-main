import pg from 'pg';
import { config } from '../server/config';

const { Pool } = pg;

async function listTeachers() {
  if (!config.databaseUrl) {
    console.error('DATABASE_URL not set');
    process.exit(1);
  }

  const pool = new Pool({ connectionString: config.databaseUrl });

  try {
    const result = await pool.query(`
      SELECT
        t.id,
        t.email,
        t.name,
        t.role,
        t.school_id,
        s.name as school_name
      FROM teachers t
      LEFT JOIN schools s ON t.school_id = s.id
      ORDER BY t.name
    `);

    if (result.rows.length === 0) {
      console.log('No teachers found in the database.');
      return;
    }

    console.log('\n📋 All Teachers:\n');
    console.log('─'.repeat(120));

    result.rows.forEach((teacher, index) => {
      console.log(`${index + 1}. ${teacher.name} (${teacher.email})`);
      console.log(`   Role: ${teacher.role}`);
      console.log(`   School ID: ${teacher.school_id || 'NULL'}`);
      console.log(`   School Name: ${teacher.school_name || 'Unknown'}`);
      console.log('─'.repeat(120));
    });

    console.log(`\nTotal teachers: ${result.rows.length}\n`);
  } catch (error) {
    console.error('❌ Error listing teachers:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

listTeachers();
