import crypto from 'node:crypto';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import { OUT_OF } from './config.js';
import { initDb, inTransaction, pool } from './db.js';
import { UserError } from './errors.js';
import { parseChemistry, parsePhysics, parseStudents } from './importers.js';
import { getResults, resultsChanged } from './results.js';
import { saveSubject } from './save.js';

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } }).single('file');

// Lets async handlers throw; the error handler at the bottom turns that into a response.
const route = (handler) => (req, res, next) => handler(req, res).catch(next);

// Runs a parser on the uploaded file. A file the parser cannot make sense of is the user's problem, not a crash.
async function readUpload(req, parser, ...args) {
  if (!req.file) throw new UserError('Choose a file to upload.');
  try {
    return await parser(req.file.buffer, ...args);
  } catch (err) {
    if (err instanceof UserError) throw err;
    throw new UserError('This file could not be read. Check that it is the right file for this box.');
  }
}

app.post('/api/upload/students', upload, route(async (req, res) => {
  const students = await readUpload(req, parseStudents);
  // A student who is already there keeps their token, so links sent to parents stay valid.
  await pool.query(
    `INSERT INTO students (roll_no, name, batch, parent_email, token)
     SELECT * FROM unnest($1::int[], $2::text[], $3::text[], $4::text[], $5::text[])
     ON CONFLICT (roll_no) DO UPDATE SET name = EXCLUDED.name, batch = EXCLUDED.batch, parent_email = EXCLUDED.parent_email`,
    [
      ...['roll_no', 'name', 'batch', 'parent_email'].map((key) => students.map((s) => s[key])),
      students.map(() => crypto.randomBytes(16).toString('hex')),
    ]);
  resultsChanged();
  res.json({ students: students.length });
}));

const parsers = { physics: parsePhysics, chemistry: parseChemistry };
app.post('/api/upload/:subject', upload, route(async (req, res) => {
  const { subject } = req.params;
  if (!Object.hasOwn(parsers, subject)) throw new UserError('Unknown subject.');
  const who = String(req.body.who ?? '').trim();
  if (!who) throw new UserError('Enter your name, so the change log can show who uploaded this.');

  const students = (await pool.query('SELECT roll_no, name, batch FROM students')).rows;
  if (!students.length) throw new UserError('Upload the student list first.');
  const parsed = await readUpload(req, parsers[subject], students);
  const summary = await inTransaction((db) => saveSubject(db, subject, parsed, { who, source: req.file.originalname }));
  resultsChanged();
  res.json(summary);
}));

app.get('/api/results', route(async (req, res) => res.json({ out_of: OUT_OF, students: await getResults() })));
app.get('/api/review', route(async (req, res) =>
  res.json((await pool.query('SELECT * FROM review_items ORDER BY subject, id')).rows)));
app.get('/api/audit', route(async (req, res) =>
  res.json((await pool.query('SELECT * FROM audit_log ORDER BY id DESC LIMIT 500')).rows)));

// The parent link. Only the secret token finds a child, and only that child is returned.
app.get('/api/parent/:token', route(async (req, res) => {
  const child = (await getResults()).find((r) => r.token === req.params.token);
  if (!child) return res.status(404).json({ error: 'This link is not valid. Please ask the institute for a new one.' });
  const { token, ...result } = child;
  res.set('Cache-Control', 'no-store').json({ out_of: OUT_OF, ...result });
}));

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

// The same server also serves the built React app. Unknown paths get the app, which handles /r/<token>.
const dist = path.resolve(import.meta.dirname, '../../client/dist');
app.use(express.static(dist));
app.get('*', (req, res) => res.sendFile(path.join(dist, 'index.html')));

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof UserError) return res.status(400).json({ error: err.message });
  if (err instanceof multer.MulterError)
    return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'This file is too large (the limit is 5 MB).' : 'The upload failed. Please try again.' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on our side. Nothing was changed. Please try again.' });
});

const port = process.env.PORT || 3001;
initDb()
  .then(() => app.listen(port, () => console.log(`Listening on port ${port}`)))
  .catch((err) => {
    console.error('Could not start:', err.message);
    process.exit(1);
  });
