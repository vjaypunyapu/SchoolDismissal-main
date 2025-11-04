import pg from 'pg';
import { config } from '../server/config';

const { Pool } = pg;

async function listAdmins() {
  if (!config.databaseUrl) {
    console.error('DATABASE_URL not set');
    process.exit(1);
  }

  const pool = new Pool({ connectionString: config.databaseUrl });

  try {
    const result = await pool.query(`
      SELECT
        id,
        email,
        name,
        role,
        school_id,
        is_super_admin,
        is_county_super_admin,
        created_at
      FROM admins
      ORDER BY created_at DESC
    `);

    if (result.rows.length === 0) {
      console.log('No admins found in the database.');
      return;
    }

    console.log('\n📋 All Admins:\n');
    console.log('─'.repeat(120));

    result.rows.forEach((admin, index) => {
      console.log(`${index + 1}. ${admin.name} (${admin.email})`);
      console.log(`   Role: ${admin.role}`);
      console.log(`   School ID: ${admin.school_id || 'N/A (County Super Admin)'}`);
      console.log(`   Super Admin: ${admin.is_super_admin ? '✅' : '❌'}`);
      console.log(`   County Super Admin: ${admin.is_county_super_admin ? '✅' : '❌'}`);
      console.log(`   Created: ${new Date(admin.created_at).toLocaleString()}`);
      console.log(`   Login URL: http://localhost:5001/admin-login`);
      console.log('─'.repeat(120));
    });

    console.log(`\nTotal admins: ${result.rows.length}\n`);
  } catch (error) {
    console.error('❌ Error listing admins:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

listAdmins();
