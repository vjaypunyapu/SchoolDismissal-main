import pg from 'pg';
import { config } from '../server/config';

const { Pool } = pg;

async function promoteToCountySuperAdmin() {
  const email = process.argv[2];

  if (!email) {
    console.error('Usage: npx tsx scripts/promote-county-admin.ts <admin-email>');
    process.exit(1);
  }

  if (!config.databaseUrl) {
    console.error('DATABASE_URL not set');
    process.exit(1);
  }

  const pool = new Pool({ connectionString: config.databaseUrl });

  try {
    // Check if admin exists
    const adminResult = await pool.query(
      'SELECT * FROM admins WHERE email = $1',
      [email.toLowerCase()]
    );

    if (adminResult.rows.length === 0) {
      console.error(`❌ Admin with email ${email} not found`);
      process.exit(1);
    }

    // Update admin to be county super admin
    await pool.query(
      `UPDATE admins
       SET is_county_super_admin = true,
           school_id = NULL,
           is_super_admin = true
       WHERE email = $1`,
      [email.toLowerCase()]
    );

    console.log(`✅ Successfully promoted ${email} to County Super Admin`);
    console.log('\nNext steps:');
    console.log('1. Login at http://localhost:5001/admin-login');
    console.log('2. Go to Settings tab');
    console.log('3. Use School Management to create schools');
    console.log('4. Use Admin Management to assign school super admins');
  } catch (error) {
    console.error('❌ Error promoting admin:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

promoteToCountySuperAdmin();
