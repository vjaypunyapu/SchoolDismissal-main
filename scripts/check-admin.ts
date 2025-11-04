import pg from 'pg';
import { config } from 'dotenv';

config();

const { Pool } = pg;

async function checkAdmin() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });

  try {
    const email = 'vjaypunyapu26@gmail.com';

    console.log(`\n🔍 Checking admin: ${email}\n`);

    const result = await pool.query(`
      SELECT
        id,
        email,
        name,
        school_id,
        is_super_admin,
        is_county_super_admin
      FROM admins
      WHERE LOWER(email) = LOWER($1)
    `, [email]);

    if (result.rows.length === 0) {
      console.log('❌ No admin found with this email');
      console.log('\n📋 All admins in database:');

      const allAdmins = await pool.query(`
        SELECT email, name, school_id, is_super_admin, is_county_super_admin
        FROM admins
        ORDER BY email
      `);

      allAdmins.rows.forEach((admin) => {
        console.log(`\n- ${admin.email}`);
        console.log(`  Name: ${admin.name}`);
        console.log(`  School ID: ${admin.school_id || 'NULL'}`);
        console.log(`  Super Admin: ${admin.is_super_admin}`);
        console.log(`  County Super Admin: ${admin.is_county_super_admin}`);
      });
    } else {
      const admin = result.rows[0];
      console.log('✅ Admin found:');
      console.log(`   Email: ${admin.email}`);
      console.log(`   Name: ${admin.name}`);
      console.log(`   School ID: ${admin.school_id || 'NULL'}`);
      console.log(`   Super Admin: ${admin.is_super_admin}`);
      console.log(`   County Super Admin: ${admin.is_county_super_admin}`);

      if (admin.school_id) {
        const school = await pool.query(`
          SELECT id, name, slug
          FROM schools
          WHERE id = $1
        `, [admin.school_id]);

        if (school.rows.length > 0) {
          console.log(`\n🏫 Associated School:`);
          console.log(`   Name: ${school.rows[0].name}`);
          console.log(`   Slug: ${school.rows[0].slug}`);
          console.log(`   Login URL: /school/${school.rows[0].slug}/admin-login`);
        }
      }
    }

    await pool.end();
  } catch (error) {
    console.error('❌ Error:', error);
    await pool.end();
    process.exit(1);
  }
}

checkAdmin();
