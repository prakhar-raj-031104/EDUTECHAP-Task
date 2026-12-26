// Adds a staff login, or replaces the password of an existing one.
//   DATABASE_URL=... node scripts/add-user.js <username> "<Full name>" owner
//   DATABASE_URL=... node scripts/add-user.js <username> "<Full name>" teacher <subject>
// The password is asked for, so it never lands in the repo or in the shell history.
import readline from 'node:readline/promises';
import { SUBJECTS } from '../src/config.js';
import { initDb, pool } from '../src/db.js';
import { hashPassword } from '../src/passwords.js';

const [username, name, role, subject = null] = process.argv.slice(2);
const valid = username && name && (role === 'owner' ? !subject : role === 'teacher' && Object.hasOwn(SUBJECTS, subject));
if (!valid) {
  console.error(`Usage: add-user.js <username> "<Full name>" owner | teacher <${Object.keys(SUBJECTS).join('|')}>`);
  process.exit(1);
}

const input = readline.createInterface({ input: process.stdin, output: process.stdout });
const password = (await input.question('Password (at least 8 characters): ')).trim();
input.close();
if (password.length < 8) {
  console.error('That password is too short.');
  process.exit(1);
}

await initDb();
await pool.query(
  `INSERT INTO users (username, name, role, subject, password_hash) VALUES ($1, $2, $3, $4, $5)
   ON CONFLICT (username) DO UPDATE SET name = $2, role = $3, subject = $4, password_hash = $5`,
  [username.toLowerCase(), name, role, subject, await hashPassword(password)]);
await pool.end();
console.log(`Saved login "${username.toLowerCase()}".`);
