// The arithmetic and checks behind a result. No database here, so it is easy to test and to change.
import { OUT_OF, SUBJECTS } from './config.js';
import { UserError } from './errors.js';

export const sum = (numbers) => numbers.reduce((a, b) => a + b, 0);
export const round1 = (n) => Math.round(n * 10) / 10;
export const pretty = (part) => part.replace('_', ' ').toUpperCase(); // part_a -> PART A

// record is a stored score { absent, marks } or undefined when nothing is stored yet.
// status is 'absent', 'pending' (marks not in yet) or 'ok' with a score out of OUT_OF.
export function subjectResult(subject, record) {
  if (record?.absent) return { status: 'absent' };
  const { parts, fullMarksFor = [] } = SUBJECTS[subject];
  const names = Object.keys(parts);
  const marks = record?.marks ?? {};
  if (names.some((part) => marks[part] === undefined)) return { status: 'pending' };
  const earned = sum(names.map((part) => (fullMarksFor.includes(part) ? parts[part] : marks[part])));
  return { status: 'ok', score: round1((earned * OUT_OF) / sum(Object.values(parts))) };
}

// Only students with a mark in every subject are ranked. Equal totals share a rank: 1, 2, 2, 4.
export function addRanks(results) {
  const ranked = results.filter((r) => r.complete).sort((a, b) => b.total - a.total);
  ranked.forEach((r, i) => {
    r.rank = i > 0 && ranked[i - 1].total === r.total ? ranked[i - 1].rank : i + 1;
  });
  return results;
}

// Checks marks typed on screen. Returns a clean { absent, marks } or throws a UserError.
export function checkEdit(subject, { absent, marks }) {
  if (absent === true) return { absent: true, marks: {} };
  const clean = {};
  for (const [part, max] of Object.entries(SUBJECTS[subject].parts)) {
    const value = marks?.[part];
    if (typeof value !== 'number' || !(value >= 0 && value <= max))
      throw new UserError(`${pretty(part)} must be a number from 0 to ${max}.`);
    clean[part] = value;
  }
  return { absent: false, marks: clean };
}
