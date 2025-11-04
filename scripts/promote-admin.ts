import { fileURLToPath } from 'url';
import { dirname } from 'path';
import pg from 'pg';
import { config } from '../server/config';

const { Pool } = pg;
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function promoteAdmin(email: string) {
  if (!config.databaseUrl) {
    console.error('❌ DATABASE_URL not set');
    process.exit(1);
  }

  const pool = new Pool({ connectionString: config.databaseUrl });

  try {
    // First check if admin exists
    const checkResult = await pool.query(
      'SELECT id, name, email, is_super_admin FROM admins WHERE email = $1',
      [email]
    );

    if (checkResult.rows.length === 0) {
      console.error(`❌ No admin found with email: ${email}`);
      console.log('\n💡 Tip: Available admins in the database:');
      const allAdmins = await pool.query('SELECT email, name FROM admins');
      if (allAdmins.rows.length === 0) {
        console.log('   (none found)');
      } else {
        allAdmins.rows.forEach((admin) => {
          console.log(`   - ${admin.email} (${admin.name})`);
        });
      }
      process.exit(1);
    }

    const admin = checkResult.rows[0];

    if (admin.is_super_admin) {
      console.log(`ℹ️  ${admin.name} (${admin.email}) is already a super admin`);
      process.exit(0);
    }

    // Promote the admin
    const updateResult = await pool.query(
      'UPDATE admins SET is_super_admin = true WHERE email = $1 RETURNING *',
      [email]
    );

    console.log(`✅ Successfully promoted ${updateResult.rows[0].name} to super admin!`);
    console.log(`   Email: ${updateResult.rows[0].email}`);
    console.log(`   ID: ${updateResult.rows[0].id}`);
    console.log('\n🎉 They can now:');
    console.log('   - Customize school branding and settings');
    console.log('   - Promote/demote other administrators');
    console.log('   - Manage school-wide configuration');

  } catch (error) {
    console.error('❌ Error:', error instanceof Error ? error.message : error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

const email = process.argv[2];

if (!email) {
  console.error('❌ Usage: npx tsx scripts/promote-admin.ts <admin-email>');
  console.log('\nExample:');
  console.log('  npx tsx scripts/promote-admin.ts admin@school.edu');
  process.exit(1);
}

promoteAdmin(email);
