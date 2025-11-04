import pg from 'pg';
import { config } from '../server/config';

const { Pool } = pg;

async function checkDuplicateAdmins() {
  const email = process.argv[2];

  if (!email) {
    console.error('Usage: npx tsx scripts/check-duplicate-admins.ts <admin-email>');
    process.exit(1);
  }

  if (!config.databaseUrl) {
    console.error('DATABASE_URL not set');
    process.exit(1);
  }

  const pool = new Pool({ connectionString: config.databaseUrl });

  try {
    const result = await pool.query(
      'SELECT * FROM admins WHERE LOWER(email) = LOWER($1) ORDER BY created_at',
      [email]
    );

    if (result.rows.length === 0) {
      console.log(`No admins found with email: ${email}`);
      return;
    }

    console.log(`\nFound ${result.rows.length} admin(s) with email: ${email}\n`);
    console.log('─'.repeat(120));

    result.rows.forEach((admin, index) => {
      console.log(`\nRecord ${index + 1}:`);
      console.log(`  ID: ${admin.id}`);
      console.log(`  Email: ${admin.email}`);
      console.log(`  Name: ${admin.name}`);
      console.log(`  Role: ${admin.role}`);
      console.log(`  School ID: ${admin.school_id || 'NULL'}`);
      console.log(`  Is Super Admin: ${admin.is_super_admin}`);
      console.log(`  Is County Super Admin: ${admin.is_county_super_admin}`);
      console.log(`  Created At: ${new Date(admin.created_at).toLocaleString()}`);
      console.log('─'.repeat(120));
    });

    if (result.rows.length > 1) {
      console.log('\n⚠️  WARNING: Multiple admin records found with the same email!');
      console.log('This can cause login issues. You should delete the duplicate records.\n');
    }
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

checkDuplicateAdmins();
