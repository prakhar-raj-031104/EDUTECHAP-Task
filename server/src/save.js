// Saves one subject's parsed file. Uploading the same file twice changes nothing:
// marks are compared with what is stored, and only real differences are written and logged.

export async function saveSubject(db, subject, parsed, { who, source }) {
  // One upload per subject at a time. The lock is released when the transaction ends.
  await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [subject]);

  const stored = await db.query('SELECT roll_no, component, value FROM marks WHERE subject = $1', [subject]);
  const oldMark = new Map(stored.rows.map((m) => [`${m.roll_no}|${m.component}`, Number(m.value)]));
  const absentRows = await db.query('SELECT roll_no FROM absences WHERE subject = $1', [subject]);
  const wasAbsent = new Set(absentRows.rows.map((a) => a.roll_no));
  const hadMarks = new Set(stored.rows.map((m) => m.roll_no));

  const toWrite = parsed.entries.filter((e) => oldMark.get(`${e.roll_no}|${e.component}`) !== e.value);
  const nowPresent = [...new Set(parsed.entries.map((e) => e.roll_no))].filter((roll) => wasAbsent.has(roll));
  const nowAbsent = parsed.absences.filter((roll) => !wasAbsent.has(roll));

  const changes = [
    ...toWrite.map((e) => [e.roll_no, e.component, oldMark.get(`${e.roll_no}|${e.component}`) ?? null, e.value]),
    ...nowPresent.map((roll) => [roll, 'attendance', 'absent', 'present']),
    ...nowAbsent.map((roll) => [roll, 'attendance', hadMarks.has(roll) ? 'present' : null, 'absent']),
  ];
  const column = (rows, i) => rows.map((row) => (row[i] === null ? null : String(row[i])));

  await db.query(
    `INSERT INTO marks (roll_no, subject, component, value)
     SELECT roll_no, $1, component, value FROM unnest($2::int[], $3::text[], $4::numeric[]) AS t(roll_no, component, value)
     ON CONFLICT (roll_no, subject, component) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [subject, toWrite.map((e) => e.roll_no), toWrite.map((e) => e.component), toWrite.map((e) => e.value)]);
  await db.query('DELETE FROM absences WHERE subject = $1 AND roll_no = ANY($2::int[])', [subject, nowPresent]);
  await db.query('INSERT INTO absences (roll_no, subject) SELECT unnest($2::int[]), $1', [subject, nowAbsent]);
  await db.query('DELETE FROM marks WHERE subject = $1 AND roll_no = ANY($2::int[])', [subject, nowAbsent]);
  await db.query(
    `INSERT INTO audit_log (who, source, subject, roll_no, component, old_value, new_value)
     SELECT $1, $2, $3, * FROM unnest($4::int[], $5::text[], $6::text[], $7::text[])`,
    [who, source, subject, ...[0, 1, 2, 3].map((i) => column(changes, i))]);

  // The review list always describes the latest file of this subject.
  await db.query('DELETE FROM review_items WHERE subject = $1', [subject]);
  await db.query(
    `INSERT INTO review_items (subject, source, row_label, reason, raw)
     SELECT $1, $2, row_label, reason, raw::jsonb FROM unnest($3::text[], $4::text[], $5::text[]) AS t(row_label, reason, raw)`,
    [subject, source, parsed.review.map((r) => r.row_label), parsed.review.map((r) => r.reason), parsed.review.map((r) => JSON.stringify(r.raw))]);

  const added = toWrite.filter((e) => !oldMark.has(`${e.roll_no}|${e.component}`)).length;
  return {
    added,
    changed: toWrite.length - added,
    unchanged: parsed.entries.length - toWrite.length,
    absent: parsed.absences.length,
    needs_review: parsed.review.length,
    warnings: parsed.warnings,
  };
}
