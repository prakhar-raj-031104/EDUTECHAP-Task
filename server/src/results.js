// Builds what the owner and parents see from the stored marks: a mark per subject, a total and a rank.
import { SUBJECTS } from './config.js';
import { pool } from './db.js';
import { addRanks, round1, subjectResult, sum } from './rules.js';

async function computeResults() {
  const [students, marks, absences] = await Promise.all([
    pool.query('SELECT roll_no, name, batch, token FROM students ORDER BY roll_no'),
    pool.query('SELECT roll_no, subject, component, value FROM marks'),
    pool.query('SELECT roll_no, subject FROM absences'),
  ]);
  const marksOf = {};
  for (const m of marks.rows) ((marksOf[m.roll_no] ??= {})[m.subject] ??= {})[m.component] = Number(m.value);
  const absent = new Set(absences.rows.map((a) => `${a.roll_no}|${a.subject}`));

  return addRanks(students.rows.map((student) => {
    const subjects = {};
    for (const subject of Object.keys(SUBJECTS))
      subjects[subject] = subjectResult(subject, marksOf[student.roll_no]?.[subject], absent.has(`${student.roll_no}|${subject}`));
    const scores = Object.values(subjects).filter((s) => s.status === 'ok').map((s) => s.score);
    return {
      ...student,
      subjects,
      total: scores.length ? round1(sum(scores)) : null,
      complete: scores.length === Object.keys(SUBJECTS).length,
      rank: null,
    };
  }));
}

// Results are worked out once and kept in memory until marks change, so 300 parents
// opening their links together cost one set of database queries, not 300.
let cached;
export function getResults() {
  cached ??= computeResults().catch((err) => {
    cached = undefined;
    throw err;
  });
  return cached;
}
export function resultsChanged() {
  cached = undefined;
}
