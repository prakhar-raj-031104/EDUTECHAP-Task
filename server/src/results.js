// Builds what the owner and parents see from the stored marks: a mark per subject, a total and a rank.
import { SUBJECTS } from './config.js';
import { pool } from './db.js';
import { addRanks, round1, subjectResult, sum } from './rules.js';

async function computeResults() {
  const [students, scores] = await Promise.all([
    pool.query('SELECT roll_no, name, batch, token FROM students ORDER BY roll_no'),
    pool.query('SELECT roll_no, subject, absent, marks, version, by_hand FROM scores'),
  ]);
  const stored = new Map(scores.rows.map((score) => [`${score.roll_no}|${score.subject}`, score]));

  return addRanks(students.rows.map((student) => {
    const subjects = {};
    for (const subject of Object.keys(SUBJECTS)) {
      const record = stored.get(`${student.roll_no}|${subject}`);
      // marks, version and by_hand are for the staff edit form; parents never receive them.
      subjects[subject] = {
        ...subjectResult(subject, record),
        marks: record?.marks ?? {},
        version: record?.version ?? 0,
        by_hand: record?.by_hand ?? false,
      };
    }
    const scored = Object.values(subjects).filter((s) => s.status === 'ok').map((s) => s.score);
    return {
      ...student,
      subjects,
      total: scored.length ? round1(sum(scored)) : null,
      complete: scored.length === Object.keys(SUBJECTS).length,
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

// What a parent may see of their own child: no token, no raw marks.
export function forParent({ roll_no, name, batch, subjects, total, rank }) {
  const shown = Object.fromEntries(Object.entries(subjects).map(([subject, s]) => [subject, { status: s.status, score: s.score }]));
  return { roll_no, name, batch, subjects: shown, total, rank };
}
