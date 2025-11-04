import pg from 'pg';
import { config } from '../server/config';

const { Pool } = pg;

async function deleteAdmin() {
  const adminId = process.argv[2];

  if (!adminId) {
    console.error('Usage: npx tsx scripts/delete-admin.ts <admin-id>');
    console.error('Example: npx tsx scripts/delete-admin.ts 8c4c38bc-d064-4f51-a0ac-4377d4071eb8');
    process.exit(1);
  }

  if (!config.databaseUrl) {
    console.error('DATABASE_URL not set');
    process.exit(1);
  }

  const pool = new Pool({ connectionString: config.databaseUrl });

  try {
    // First, show what we're about to delete
    const checkResult = await pool.query(
      'SELECT * FROM admins WHERE id = $1',
      [adminId]
    );

    if (checkResult.rows.length === 0) {
      console.error(`❌ No admin found with ID: ${adminId}`);
      process.exit(1);
    }

    const admin = checkResult.rows[0];
    console.log('\n⚠️  About to DELETE this admin:');
    console.log(`  ID: ${admin.id}`);
    console.log(`  Email: ${admin.email}`);
    console.log(`  Name: ${admin.name}`);
    console.log(`  School ID: ${admin.school_id || 'NULL'}`);
    console.log(`  Is Super Admin: ${admin.is_super_admin}`);
    console.log(`  Created At: ${new Date(admin.created_at).toLocaleString()}\n`);

    // Delete the admin
    await pool.query('DELETE FROM admins WHERE id = $1', [adminId]);

    console.log('✅ Admin deleted successfully!\n');
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

deleteAdmin();
