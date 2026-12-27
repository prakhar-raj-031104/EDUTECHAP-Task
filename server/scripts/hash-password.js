// Prints the hash of a password, for the STAFF_LOGINS setting on the host.
//   node scripts/hash-password.js
import readline from 'node:readline/promises';
import { hashPassword } from '../src/passwords.js';

const input = readline.createInterface({ input: process.stdin, output: process.stderr });
const password = (await input.question('Password: ')).trim();
input.close();
console.log(await hashPassword(password));
