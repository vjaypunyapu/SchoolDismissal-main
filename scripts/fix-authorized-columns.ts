import { drizzle } from 'drizzle-orm/node-postgres';
import pkg from 'pg';
const { Client } = pkg;

async function fixColumns() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
  });

  try {
    await client.connect();
    console.log('Connected to database');

    // Add columns if they don't exist
    console.log('Adding authorized_person_id column...');
    await client.query('ALTER TABLE authorized_pickup_persons ADD COLUMN IF NOT EXISTS authorized_person_id VARCHAR');

    console.log('Adding child_id column...');
    await client.query('ALTER TABLE authorized_pickup_persons ADD COLUMN IF NOT EXISTS child_id VARCHAR');

    console.log('Adding expires_at column...');
    await client.query('ALTER TABLE authorized_pickup_persons ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP');

    console.log('Adding used_at column...');
    await client.query('ALTER TABLE authorized_pickup_persons ADD COLUMN IF NOT EXISTS used_at TIMESTAMP');

    // Verify columns
    console.log('\nVerifying columns exist:');
    const result = await client.query(`
      SELECT column_name, data_type
      FROM information_schema.columns
      WHERE table_name = 'authorized_pickup_persons'
      ORDER BY ordinal_position
    `);

    console.log('\nColumns in authorized_pickup_persons table:');
    result.rows.forEach((row: any) => {
      console.log(`  - ${row.column_name}: ${row.data_type}`);
    });

    console.log('\nColumns fixed successfully!');
  } catch (error) {
    console.error('Error fixing columns:', error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

fixColumns();
