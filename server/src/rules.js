// The arithmetic behind a result. No database here, so it is easy to test and to change.
import { OUT_OF, SUBJECTS } from './config.js';

export const sum = (numbers) => numbers.reduce((a, b) => a + b, 0);
export const round1 = (n) => Math.round(n * 10) / 10;

// status is 'absent', 'pending' (marks not in yet) or 'ok' with a score out of OUT_OF.
export function subjectResult(subject, marks = {}, absent = false) {
  if (absent) return { status: 'absent' };
  const { parts, fullMarksFor = [] } = SUBJECTS[subject];
  const names = Object.keys(parts);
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
