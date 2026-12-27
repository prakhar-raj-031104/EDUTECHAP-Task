import fs from 'node:fs';
import pg from 'pg';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set');

export const pool = new pg.Pool({
  connectionString: url,
  ssl: /@(localhost|127\.0\.0\.1)[:/]/.test(url) ? false : true, // hosted databases require an encrypted connection
  max: 5, // free database plans allow few connections
});

// An idle connection dropped by the database must not crash the server.
pool.on('error', (err) => console.error('Database connection error:', err.message));

// Creates the tables if they are missing, and any staff login listed in STAFF_LOGINS that does
// not exist yet. Safe to run on every start. STAFF_LOGINS is a JSON list of
// { username, name, role, subject, password_hash }; make a hash with scripts/hash-password.js.
export async function initDb() {
  await pool.query(fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  for (const u of JSON.parse(process.env.STAFF_LOGINS || '[]'))
    await pool.query(
      `INSERT INTO users (username, name, role, subject, password_hash) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (username) DO NOTHING`,
      [u.username, u.name, u.role, u.subject ?? null, u.password_hash]);
}

// Runs fn in one transaction, so a file is saved completely or not at all.
export async function inTransaction(fn) {
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    const result = await fn(db);
    await db.query('COMMIT');
    return result;
  } catch (err) {
    await db.query('ROLLBACK');
    throw err;
  } finally {
    db.release();
  }
}
