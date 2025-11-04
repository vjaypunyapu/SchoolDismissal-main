import pg from 'pg';
import { config } from '../server/config';

const { Pool } = pg;

async function clearSessions() {
  if (!config.databaseUrl) {
    console.error('DATABASE_URL not set');
    process.exit(1);
  }

  const pool = new Pool({ connectionString: config.databaseUrl });

  try {
    // Check if there's a sessions table
    const tablesResult = await pool.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'sessions'
    `);

    if (tablesResult.rows.length > 0) {
      // Clear all sessions from the database
      const result = await pool.query('DELETE FROM sessions');
      console.log(`✅ Deleted ${result.rowCount} session(s) from database`);
    } else {
      console.log('ℹ️  No sessions table found (sessions may be in-memory only)');
    }

    console.log('\n📋 Next steps:');
    console.log('1. Restart your dev server to clear in-memory sessions');
    console.log('2. Clear browser cookies for localhost:5001');
    console.log('3. Login again with vjaypunyapu26@gmail.com\n');
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

clearSessions();
