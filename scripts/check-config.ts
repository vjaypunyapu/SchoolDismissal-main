import { config } from '../server/config';

console.log('\n📋 Current Configuration:\n');
console.log('ADMIN_EMAILS:', config.adminEmails);
console.log('Number of admin emails:', config.adminEmails?.length || 0);
console.log('\nAdmin emails list:');
config.adminEmails?.forEach((email, i) => {
  console.log(`  ${i + 1}. "${email}" (length: ${email.length})`);
});

const testEmail = 'vjaypunyapu26@gmail.com';
console.log(`\n🔍 Checking if "${testEmail}" is in the list:`);
console.log('Exact match:', config.adminEmails?.includes(testEmail));
console.log('Lowercase match:', config.adminEmails?.includes(testEmail.toLowerCase()));

console.log('\n🔍 Case-insensitive check:');
const found = config.adminEmails?.some(e => e.toLowerCase() === testEmail.toLowerCase());
console.log('Found:', found);
