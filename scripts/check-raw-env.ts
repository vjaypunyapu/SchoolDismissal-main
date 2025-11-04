import dotenv from 'dotenv';

dotenv.config();

console.log('\n📋 Raw Environment Variables:\n');
console.log('ADMIN_EMAILS (raw):', JSON.stringify(process.env.ADMIN_EMAILS));
console.log('ADMIN_EMAILS length:', process.env.ADMIN_EMAILS?.length);

if (process.env.ADMIN_EMAILS) {
  const parts = process.env.ADMIN_EMAILS.split(',');
  console.log('\nSplit by comma:');
  parts.forEach((part, i) => {
    console.log(`  ${i}: "${part}" (trimmed: "${part.trim()}")`);
  });
}
