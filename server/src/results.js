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

// Staff always get fresh results, straight from the database.
export const getResults = computeResults;

// Parents get results that are at most a few seconds old. When 300 parents open their links
// together, each running copy of the server asks the database once every few seconds, not 300 times.
// The age limit (not a "marks changed" signal) keeps this correct when the host runs several copies.
const PARENT_CACHE_MS = 5000;
let cached = { at: 0, byToken: null };
export async function getResultForParent(token) {
  if (Date.now() - cached.at > PARENT_CACHE_MS) {
    const byToken = computeResults().then((results) => new Map(results.map((r) => [r.token, r])));
    byToken.catch(() => { cached = { at: 0, byToken: null }; }); // a failed read is not kept
    cached = { at: Date.now(), byToken };
  }
  return (await cached.byToken).get(token);
}

// What a parent may see of their own child: no token, no raw marks.
export function forParent({ roll_no, name, batch, subjects, total, rank }) {
  const shown = Object.fromEntries(Object.entries(subjects).map(([subject, s]) => [subject, { status: s.status, score: s.score }]));
  return { roll_no, name, batch, subjects: shown, total, rank };
}
