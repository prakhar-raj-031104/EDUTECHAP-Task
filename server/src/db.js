import pg from 'pg';
import fs from 'node:fs';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('Set DATABASE_URL');

export const pool = new pg.Pool({
  connectionString: url,
  // Hosted Postgres needs SSL; local Postgres does not.
  ssl: /localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false },
  max: 5,
});

export async function initDb() {
  const sql = fs.readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
  await pool.query(sql);
}

// Run fn inside one transaction: a file is imported fully or not at all.
export async function inTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}
