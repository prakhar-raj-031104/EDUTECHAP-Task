// All the owner's rules live here, in one place.
export const RULES = {
  physics:   { max: 40 },
  chemistry: { rawMax: 50, max: 40 },   // shown out of 40
  physicsQ3FullMarks: 10,               // printing mistake: everyone who wrote gets full
};

const round1 = (n) => Math.round(n * 10) / 10;

function subjectScore(subject, parts, absent) {
  if (absent) return { status: 'absent' };
  if (subject === 'physics') {
    if (['q1', 'q2', 'q3', 'q4'].some((k) => parts[k] === undefined)) return { status: 'pending' };
    return { status: 'ok', score: parts.q1 + parts.q2 + RULES.physicsQ3FullMarks + parts.q4 };
  }
  if (subject === 'chemistry') {
    if (parts.part_a === undefined || parts.part_b === undefined) return { status: 'pending' };
    const raw = parts.part_a + parts.part_b;
    return { status: 'ok', score: round1((raw * RULES.chemistry.max) / RULES.chemistry.rawMax) };
  }
}

export async function computeResults(db) {
  const students = (await db.query('SELECT roll_no, name, batch, token FROM students ORDER BY roll_no')).rows;
  const marks = (await db.query('SELECT roll_no, subject, component, value FROM marks')).rows;
  const absences = (await db.query('SELECT roll_no, subject FROM absences')).rows;

  const parts = {};
  for (const m of marks) ((parts[m.roll_no] ??= {})[m.subject] ??= {})[m.component] = Number(m.value);
  const absent = new Set(absences.map((a) => `${a.roll_no}|${a.subject}`));

  const results = students.map((s) => {
    const subjects = {};
    for (const subject of ['physics', 'chemistry'])
      subjects[subject] = subjectScore(subject, parts[s.roll_no]?.[subject] ?? {}, absent.has(`${s.roll_no}|${subject}`));
    const done = Object.values(subjects).filter((x) => x.status === 'ok');
    const complete = done.length === Object.keys(subjects).length;
    return { ...s, subjects, total: done.length ? round1(done.reduce((a, x) => a + x.score, 0)) : null, complete, rank: null };
  });

  // Rank only students with a mark in every subject. Equal totals share a rank (1, 2, 2, 4).
  const ranked = results.filter((r) => r.complete).sort((a, b) => b.total - a.total);
  ranked.forEach((r, i) => { r.rank = i > 0 && ranked[i - 1].total === r.total ? ranked[i - 1].rank : i + 1; });
  return results;
}
