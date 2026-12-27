import crypto from 'node:crypto';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import multer from 'multer';
import { checkRegister, readPhoto } from './register.js';
import { endSession, mustBeOwner, mustTeach, requireUser, startSession } from './auth.js';
import { OUT_OF, SUBJECTS } from './config.js';
import { inTransaction, pool } from './db.js';
import { UserError } from './errors.js';
import { parseChemistry, parsePhysics, parseStudents } from './importers.js';
import { passwordMatches } from './passwords.js';
import { forParent, getResults, getResultsForParents } from './results.js';
import { reportRegisterProblems, saveEdit, saveEdits, saveUpload } from './save.js';

const app = express();
app.set('trust proxy', 1); // the host puts one proxy in front of us; needed to see the real client address
app.use(express.json({ limit: '100kb' }));
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } }).single('file');

// Lets async handlers throw; the error handler at the bottom turns that into a response.
const route = (handler) => (req, res, next) => handler(req, res).catch(next);

function subjectFrom(req) {
  const { subject } = req.params;
  if (!Object.hasOwn(SUBJECTS, subject)) throw new UserError('Unknown subject.', 404);
  return subject;
}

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

// ---- Parents: no login. Only the secret token finds a child, and only that child is returned. ----

app.get('/api/parent/:token', route(async (req, res) => {
  const child = (await getResultsForParents()).find((r) => r.token === req.params.token);
  if (!child) throw new UserError('This link is not valid. Please ask the institute for a new one.', 404);
  res.set('Cache-Control', 'no-store').json({ out_of: OUT_OF, ...forParent(child) });
}));

// ---- Login ----

const loginLimit = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Too many login attempts. Please wait 15 minutes and try again.' },
});
app.post('/api/login', loginLimit, route(async (req, res) => {
  const username = String(req.body.username ?? '').trim().toLowerCase();
  const { rows: [user] } = await pool.query('SELECT * FROM users WHERE username = $1', [username]);
  if (!user || !(await passwordMatches(String(req.body.password ?? ''), user.password_hash)))
    throw new UserError('Wrong username or password.', 401);
  startSession(res, user);
  res.json({ ok: true });
}));
app.post('/api/logout', (req, res) => {
  endSession(res);
  res.json({ ok: true });
});

// ---- Staff: everything below needs a login ----

app.use('/api', requireUser);

app.get('/api/me', (req, res) => res.json({ user: req.user, subjects: SUBJECTS, out_of: OUT_OF }));
app.get('/api/results', route(async (req, res) => res.json(await getResults())));
app.get('/api/review', route(async (req, res) =>
  res.json((await pool.query('SELECT * FROM review_items WHERE NOT dismissed ORDER BY subject, id')).rows)));
app.get('/api/audit', route(async (req, res) =>
  res.json((await pool.query('SELECT * FROM audit_log ORDER BY id DESC LIMIT 500')).rows)));

app.post('/api/upload/students', upload, route(async (req, res) => {
  mustBeOwner(req.user);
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
  res.json({ students: students.length });
}));

const parsers = { physics: parsePhysics, chemistry: parseChemistry };
app.post('/api/upload/:subject', upload, route(async (req, res) => {
  const subject = subjectFrom(req);
  mustTeach(req.user, subject);
  if (!parsers[subject]) throw new UserError('Marks for this subject cannot be uploaded as a file yet. Enter them on the Results page.');
  const students = (await pool.query('SELECT roll_no, name, batch FROM students')).rows;
  if (!students.length) throw new UserError('The owner has to upload the student list first.');

  const parsed = await readUpload(req, parsers[subject], students);
  const summary = await inTransaction((db) =>
    saveUpload(db, subject, parsed, { who: req.user.name, source: req.file.originalname }));
  res.json(summary);
}));

app.put('/api/scores/:subject/:rollNo', route(async (req, res) => {
  const subject = subjectFrom(req);
  mustTeach(req.user, subject);
  await inTransaction((db) => saveEdit(db, subject, Number(req.params.rollNo), req.body, req.user.name));
  res.json({ ok: true });
}));

// Reads a photo of a paper register and suggests marks. No mark is saved here;
// what could not be read is recorded in the review list.
app.post('/api/register/:subject/read', upload, route(async (req, res) => {
  const subject = subjectFrom(req);
  mustTeach(req.user, subject);
  if (!req.file) throw new UserError('Choose a photo of the register.');
  const students = (await pool.query('SELECT roll_no, name FROM students')).rows;
  const rows = await readPhoto(req.file.buffer, req.file.mimetype);
  const check = checkRegister(rows, students, Object.values(SUBJECTS[subject].parts)[0]);
  const reported = await inTransaction((db) => reportRegisterProblems(db, subject, check, students));
  res.json({ ...check, reported });
}));

app.put('/api/scores/:subject', route(async (req, res) => {
  const subject = subjectFrom(req);
  mustTeach(req.user, subject);
  await inTransaction((db) => saveEdits(db, subject, req.body.edits, req.user.name));
  res.json({ ok: true });
}));

app.post('/api/review/:id/dismiss', route(async (req, res) => {
  const { rows: [item] } = await pool.query('SELECT subject FROM review_items WHERE id = $1', [Number(req.params.id) || 0]);
  if (!item) throw new UserError('This item no longer exists.', 404);
  mustTeach(req.user, item.subject);
  await pool.query('UPDATE review_items SET dismissed = true WHERE id = $1', [req.params.id]);
  res.json({ ok: true });
}));

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

// ---- Errors ----

export function handleError(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err instanceof UserError) return res.status(err.status).json({ error: err.message });
  if (err instanceof multer.MulterError)
    return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'This file is too large (the limit is 5 MB).' : 'The upload failed. Please try again.' });
  if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') return res.status(400).json({ error: 'The request could not be read.' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on our side. Nothing was changed. Please try again.' });
}

export default app;
