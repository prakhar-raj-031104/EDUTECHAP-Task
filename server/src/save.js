// The only place that changes marks. Every change is logged, and three rules protect the data:
//   1. Saving the same thing twice changes nothing, so a re-uploaded file cannot double anything.
//   2. Marks typed in by a person are never overwritten by a file.
//   3. An edit must start from the latest version, so one teacher cannot wipe out another's change.
import { UserError } from './errors.js';
import { checkEdit } from './rules.js';

// One writer per subject at a time. The lock is released when the transaction ends.
const lockSubject = (db, subject) => db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [subject]);

// What differs between the stored score and the new one, as [component, old value, new value].
export function differences(old, next) {
  const changes = [];
  const attendance = (score) => (score.absent ? 'absent' : 'present');
  if ((old?.absent ?? false) !== next.absent) changes.push(['attendance', old ? attendance(old) : null, attendance(next)]);
  for (const part of new Set([...Object.keys(old?.marks ?? {}), ...Object.keys(next.marks)]))
    if (old?.marks[part] !== next.marks[part]) changes.push([part, old?.marks[part] ?? null, next.marks[part] ?? null]);
  return changes;
}

// records: [{ roll_no, absent, marks, changes }]
async function write(db, subject, records, { who, source, byHand }) {
  await db.query(
    `INSERT INTO scores (roll_no, subject, absent, marks, by_hand, updated_by)
     SELECT roll_no, $1, absent, marks::jsonb, $2, $3 FROM unnest($4::int[], $5::bool[], $6::text[]) AS t(roll_no, absent, marks)
     ON CONFLICT (roll_no, subject) DO UPDATE SET
       absent = EXCLUDED.absent, marks = EXCLUDED.marks, by_hand = EXCLUDED.by_hand,
       updated_by = EXCLUDED.updated_by, updated_at = now(), version = scores.version + 1`,
    [subject, byHand, who, records.map((r) => r.roll_no), records.map((r) => r.absent), records.map((r) => JSON.stringify(r.marks))]);

  const log = records.flatMap((r) => r.changes.map((change) => [r.roll_no, ...change]));
  const column = (i) => log.map((row) => (row[i] === null ? null : String(row[i])));
  await db.query(
    `INSERT INTO audit_log (who, source, subject, roll_no, component, old_value, new_value)
     SELECT $1, $2, $3, * FROM unnest($4::int[], $5::text[], $6::text[], $7::text[])`,
    [who, source, subject, column(0), column(1), column(2), column(3)]);
}

// Saves a parsed file (see judge() in importers.js) and returns a summary for the uploader.
export async function saveUpload(db, subject, parsed, { who, source }) {
  await lockSubject(db, subject);
  const { rows } = await db.query('SELECT roll_no, absent, marks, by_hand, updated_by FROM scores WHERE subject = $1', [subject]);
  const stored = new Map(rows.map((score) => [score.roll_no, score]));

  const toWrite = [];
  const summary = { added: 0, changed: 0, unchanged: 0, kept_by_hand: 0 };
  // A person has already decided about hand-entered students; the file has no say there.
  const review = parsed.review.filter((item) => !stored.get(item.roll_no)?.by_hand);

  for (const row of parsed.rows) {
    const old = stored.get(row.roll_no);
    const changes = differences(old, row);
    if (!changes.length) summary.unchanged++;
    else if (old?.by_hand) {
      summary.kept_by_hand++;
      review.push({
        roll_no: row.roll_no, row_label: row.label, raw: row.raw,
        reason: `The file differs from the marks ${old.updated_by} entered by hand. The hand-entered marks were kept.`,
      });
    } else {
      old ? summary.changed++ : summary.added++;
      toWrite.push({ ...row, changes });
    }
  }
  await write(db, subject, toWrite, { who, source, byHand: false });

  // The review list follows the latest file, except items a person has already dismissed.
  await db.query('DELETE FROM review_items WHERE subject = $1 AND NOT dismissed', [subject]);
  await db.query(
    `INSERT INTO review_items (subject, source, roll_no, row_label, reason, raw)
     SELECT $1, $2, roll_no, row_label, reason, raw::jsonb
     FROM unnest($3::int[], $4::text[], $5::text[], $6::text[]) AS t(roll_no, row_label, reason, raw)
     ON CONFLICT (subject, row_label, reason) DO NOTHING`,
    [subject, source, review.map((r) => r.roll_no), review.map((r) => r.row_label), review.map((r) => r.reason), review.map((r) => JSON.stringify(r.raw))]);
  const open = await db.query('SELECT count(*)::int AS n FROM review_items WHERE subject = $1 AND NOT dismissed', [subject]);

  return { ...summary, needs_review: open.rows[0].n, warnings: parsed.warnings };
}

// Saves marks typed on screen. edit: { absent, marks, version }, where version is the one
// the person was looking at (0 when there were no marks yet).
export async function saveEdit(db, subject, rollNo, edit, who) {
  const next = checkEdit(subject, edit);
  if (!Number.isInteger(rollNo) || !Number.isInteger(edit.version)) throw new UserError('The request could not be read.');
  await lockSubject(db, subject);
  const student = await db.query('SELECT 1 FROM students WHERE roll_no = $1', [rollNo]);
  if (!student.rowCount) throw new UserError('This student is not on the list.', 404);

  const { rows: [old] } = await db.query('SELECT absent, marks, version FROM scores WHERE subject = $1 AND roll_no = $2', [subject, rollNo]);
  if ((old?.version ?? 0) !== edit.version)
    throw new UserError('Someone else changed these marks while you were editing. Nothing was saved. The latest marks are shown now; please check them and try again.', 409);

  const changes = differences(old, next);
  if (changes.length) await write(db, subject, [{ roll_no: rollNo, ...next, changes }], { who, source: 'edited on screen', byHand: true });
  // Typing in a student's marks answers any open question about them.
  await db.query('UPDATE review_items SET dismissed = true WHERE subject = $1 AND roll_no = $2', [subject, rollNo]);
}

// Saves a whole list of typed-in marks (the register entry screen) or none of them.
// edits: [{ roll_no, absent, marks, version }]
export async function saveEdits(db, subject, edits, who) {
  if (!Array.isArray(edits) || !edits.length) throw new UserError('There is nothing to save.');
  for (const edit of edits) {
    try {
      await saveEdit(db, subject, edit.roll_no, edit, who);
    } catch (err) {
      if (err instanceof UserError) err.message = `Roll ${edit.roll_no}: ${err.message}`;
      throw err;
    }
  }
}

// Records what could not be read from a register photo in the review list, so the subject's
// teacher and the owner see it there until someone enters the mark or dismisses the row.
// check: the result of checkRegister. Students who already have marks are not reported.
export async function reportRegisterProblems(db, subject, check, students) {
  const source = 'register photo';
  const names = new Map(students.map((s) => [s.roll_no, s.name]));
  const done = new Set((await db.query('SELECT roll_no FROM scores WHERE subject = $1', [subject])).rows.map((r) => r.roll_no));

  const items = new Map(); // one item per roll number and reason
  const add = (roll, reason, read) => {
    if (done.has(roll)) return;
    const key = `${roll}|${reason}`;
    const item = items.get(key) ?? { roll_no: names.has(roll) ? roll : null, row_label: names.has(roll) ? `${roll} ${names.get(roll)}` : `Roll ${roll}`, reason, raw: [] };
    if (read !== undefined) item.raw.push(`Roll ${roll}: ${read}`);
    items.set(key, item);
  };
  for (const p of check.problems) add(p.roll_no, p.why, p.read);
  for (const roll of check.missing) add(roll, 'The register photo has no row for this student.');

  const list = [...items.values()];
  await db.query('DELETE FROM review_items WHERE subject = $1 AND source = $2 AND NOT dismissed', [subject, source]);
  await db.query(
    `INSERT INTO review_items (subject, source, roll_no, row_label, reason, raw)
     SELECT $1, $2, roll_no, row_label, reason, raw::jsonb
     FROM unnest($3::int[], $4::text[], $5::text[], $6::text[]) AS t(roll_no, row_label, reason, raw)
     ON CONFLICT (subject, row_label, reason) DO NOTHING`,
    [subject, source, list.map((r) => r.roll_no), list.map((r) => r.row_label), list.map((r) => r.reason), list.map((r) => JSON.stringify(r.raw))]);
  return list.length;
}
