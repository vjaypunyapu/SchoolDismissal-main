import pg from 'pg';
import { config } from '../server/config';
import fs from 'fs';
import path from 'path';

const { Pool } = pg;

async function runMigration() {
  if (!config.databaseUrl) {
    console.error('DATABASE_URL not set');
    process.exit(1);
  }

  const pool = new Pool({ connectionString: config.databaseUrl });

  try {
    const migrationPath = path.join(process.cwd(), 'migrations', '0002_add_school_slug.sql');
    const sql = fs.readFileSync(migrationPath, 'utf8');

    console.log('Running migration: 0002_add_school_slug.sql');
    await pool.query(sql);
    console.log('✅ Migration completed successfully!');

    // Show the updated schools
    const result = await pool.query('SELECT id, name, slug FROM schools ORDER BY name');
    console.log('\n📋 Schools with slugs:');
    result.rows.forEach((school) => {
      console.log(`  - ${school.name}: /school/${school.slug}`);
    });
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

runMigration();
