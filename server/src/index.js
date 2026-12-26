import express from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, initDb, inTransaction } from './db.js';
import { parseStudents, parsePhysics, parseChemistry } from './importers.js';
import { saveSubject } from './save.js';
import { computeResults } from './results.js';

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
const wrap = (fn) => (req, res) => fn(req, res).catch((e) => res.status(400).json({ error: e.message }));

app.post('/api/upload/students', upload.single('file'), wrap(async (req, res) => {
  const list = parseStudents(req.file.buffer);
  await inTransaction(async (db) => {
    for (const s of list)
      await db.query(
        `INSERT INTO students (roll_no, name, batch, parent_email, token) VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (roll_no) DO UPDATE SET name=$2, batch=$3, parent_email=$4`, // token is kept, links stay valid
        [s.roll_no, s.name, s.batch, s.parent_email, crypto.randomBytes(16).toString('hex')]);
  });
  res.json({ students: list.length });
}));

const parsers = { physics: parsePhysics, chemistry: parseChemistry };
app.post('/api/upload/:subject', upload.single('file'), wrap(async (req, res) => {
  const { subject } = req.params;
  if (!parsers[subject]) throw new Error('Unknown subject');
  const summary = await inTransaction(async (db) => {
    const students = (await db.query('SELECT roll_no, name, batch FROM students')).rows;
    if (!students.length) throw new Error('Upload students.csv first');
    const parsed = parsers[subject](req.file.buffer, students);
    return saveSubject(db, subject, parsed, {
      who: req.body.who || 'unknown', source: req.file.originalname, students });
  });
  res.json(summary);
}));

app.get('/api/results', wrap(async (req, res) => res.json(await computeResults(pool))));
app.get('/api/review', wrap(async (req, res) =>
  res.json((await pool.query('SELECT * FROM review_items ORDER BY subject, id')).rows)));
app.get('/api/audit', wrap(async (req, res) =>
  res.json((await pool.query('SELECT * FROM audit_log ORDER BY id DESC LIMIT 500')).rows)));

// The parent link. Only the secret token finds a child, and only that child is returned.
app.get('/api/parent/:token', wrap(async (req, res) => {
  const mine = (await computeResults(pool)).find((r) => r.token === req.params.token);
  if (!mine) return res.status(404).json({ error: 'This link is not valid' });
  const { token, ...safe } = mine;
  res.json(safe);
}));

// In production the same server also serves the built React app.
const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
app.use(express.static(dist));
app.get('*', (req, res) => res.sendFile(path.join(dist, 'index.html')));

const port = process.env.PORT || 3001;
initDb().then(() => app.listen(port, () => console.log(`Listening on ${port}`)));
