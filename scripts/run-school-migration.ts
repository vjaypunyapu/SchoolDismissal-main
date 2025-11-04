import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import pg from 'pg';
import { config } from '../server/config';

const { Pool } = pg;
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function runMigration() {
  if (!config.databaseUrl) {
    console.error('DATABASE_URL not set');
    process.exit(1);
  }

  const pool = new Pool({ connectionString: config.databaseUrl });

  try {
    const migrationSql = readFileSync(
      join(__dirname, '../migrations/0002_add_multi_school_support.sql'),
      'utf-8'
    );

    console.log('Running multi-school migration...');
    await pool.query(migrationSql);
    console.log('✅ Multi-school migration completed successfully!');
    console.log('\nNext steps:');
    console.log('1. Create schools for your county');
    console.log('2. Assign school super admins to each school');
    console.log('3. Assign teachers to their respective schools');
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

runMigration();
