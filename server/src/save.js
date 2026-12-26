// Writes a parsed file into the database. Safe to run twice with the same file:
// unchanged marks are skipped, changed marks are updated and logged.

const same = (a, b) => Number(a) === Number(b);

export async function saveSubject(db, subject, parsed, { who, source, students }) {
  const summary = { added: 0, changed: 0, unchanged: 0, absent: parsed.absences.length };
  const log = (roll, component, oldV, newV) =>
    db.query(
      `INSERT INTO audit_log (who, source, roll_no, subject, component, old_value, new_value)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [who, source, roll, subject, component, oldV, newV]
    );

  for (const e of parsed.entries) {
    const key = [e.roll_no, subject, e.component];
    const was = await db.query(
      'SELECT value FROM marks WHERE roll_no=$1 AND subject=$2 AND component=$3 FOR UPDATE', key);
    if (was.rows.length && same(was.rows[0].value, e.value)) { summary.unchanged++; continue; }
    await db.query(
      `INSERT INTO marks (roll_no, subject, component, value) VALUES ($1,$2,$3,$4)
       ON CONFLICT (roll_no, subject, component) DO UPDATE SET value=$4, updated_at=now()`,
      [...key, e.value]);
    await log(e.roll_no, e.component, was.rows[0]?.value ?? null, String(e.value));
    was.rows.length ? summary.changed++ : summary.added++;
    // Marks arriving means the student is not absent after all.
    const gone = await db.query('DELETE FROM absences WHERE roll_no=$1 AND subject=$2', [e.roll_no, subject]);
    if (gone.rowCount) await log(e.roll_no, 'attendance', 'absent', 'present');
  }

  for (const roll of parsed.absences) {
    const ins = await db.query(
      'INSERT INTO absences (roll_no, subject) VALUES ($1,$2) ON CONFLICT DO NOTHING', [roll, subject]);
    if (ins.rowCount) {
      await db.query('DELETE FROM marks WHERE roll_no=$1 AND subject=$2', [roll, subject]);
      await log(roll, 'attendance', null, 'absent');
    }
  }

  // The review list for a subject always reflects the latest file.
  await db.query('DELETE FROM review_items WHERE subject=$1', [subject]);
  for (const r of parsed.review)
    await db.query(
      'INSERT INTO review_items (subject, source, row_label, reason, raw) VALUES ($1,$2,$3,$4,$5)',
      [subject, source, r.row_label, r.reason, JSON.stringify(r.raw)]);

  // Students with nothing in this file keep whatever they had. We never delete.
  const missing = students.filter((s) => !parsed.seen.has(s.roll_no));
  const warnings = [...parsed.warnings];
  if (missing.length)
    warnings.push(`Not in this file (existing marks kept as they were): ${missing.map((s) => `${s.roll_no} ${s.name}`).join(', ')}`);
  return { ...summary, needs_review: parsed.review.length, warnings };
}
