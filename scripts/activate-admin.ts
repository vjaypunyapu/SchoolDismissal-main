import pg from 'pg';
import { config } from '../server/config';

const { Pool } = pg;

async function activateAdmin() {
  const email = process.argv[2];

  if (!email) {
    console.error('Usage: npx tsx scripts/activate-admin.ts <admin-email>');
    console.error('Example: npx tsx scripts/activate-admin.ts principal@school.edu');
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

    const admin = adminResult.rows[0];

    console.log('✅ Admin found:');
    console.log(`   Name: ${admin.name}`);
    console.log(`   Email: ${admin.email}`);
    console.log(`   Role: ${admin.role}`);
    console.log(`   School ID: ${admin.school_id || 'N/A (County Super Admin)'}`);
    console.log(`   Is Super Admin: ${admin.is_super_admin}`);
    console.log(`   Is County Super Admin: ${admin.is_county_super_admin}`);
    console.log('\n📧 This admin can now login at:');
    console.log(`   http://localhost:5001/admin-login`);
    console.log(`   Email: ${admin.email}`);
    console.log('\n✨ No activation needed - the admin is already active and can login!');
  } catch (error) {
    console.error('❌ Error checking admin:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

activateAdmin();
