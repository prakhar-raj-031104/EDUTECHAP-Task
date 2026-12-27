// Runs the importers on the institute's real files, exactly as given.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { parseChemistry, parsePhysics, parseStudents } from '../src/importers.js';
import { namesMatch } from '../src/names.js';
import { addRanks, checkEdit, subjectResult } from '../src/rules.js';

const file = (name) => fs.readFileSync(new URL(`../../sample-data/${name}`, import.meta.url));
const students = parseStudents(file('students.csv'));
const marksOf = (parsed, roll) => parsed.rows.find((row) => row.roll_no === roll)?.marks;
const absent = (parsed) => parsed.rows.filter((row) => row.absent).map((row) => row.roll_no);
const reviewed = (parsed) => parsed.review.map((r) => r.row_label).sort();

test('student list', () => {
  assert.equal(students.length, 36);
  assert.equal(students.filter((s) => s.name === 'Aarav Sharma').length, 2);
});

test('names written differently are the same student, similar names are not', () => {
  for (const [a, b] of [['Md. Faizan', 'Mohammed Faizan'], ['R Vignesh', 'Vignesh R'], ['Reddy, Pranav', 'Pranav Reddy'],
    ['Kavya Bhatt', 'Kavya Bhat'], ['sneha kulkarni ', 'Sneha Kulkarni'], ['Ananya I', 'Ananya Iyengar']])
    assert.ok(namesMatch(a, b), `${a} = ${b}`);
  assert.ok(!namesMatch('Ananya Iyer', 'Ananya Iyengar'));
  assert.ok(!namesMatch('Riya Thomas', 'Ritu Verma'));
});

test('physics: clean rows are saved, doubtful rows go to review', async () => {
  const physics = await parsePhysics(file('physics_marks.xlsx'), students);
  assert.deepEqual(reviewed(physics), ['108 Tanvi Deshpande', '112 Rohan Das', '120 Neha Singh', '141 Karthik S']);
  assert.deepEqual(absent(physics), [111, 114]);
  assert.deepEqual(marksOf(physics, 106), { q1: 5, q2: 9, q3: 7, q4: 7 }, '"6+1" is 7');
  assert.deepEqual(marksOf(physics, 122), { q1: 7, q2: 0, q3: 5, q4: 6 }, '"-" is 0');
  assert.deepEqual(marksOf(physics, 133), { q1: 4, q2: 9, q3: 8, q4: 0 }, 'letter O is 0');
  assert.deepEqual(marksOf(physics, 118), { q1: 6, q2: 10, q3: 4, q4: 5 }, 'missing roll number, found by name');
  assert.equal(physics.warnings.filter((w) => w.includes("file's total")).length, 3, 'three wrong totals');
});

test('chemistry: students are found by name', () => {
  const chemistry = parseChemistry(file('chemistry_marks.csv'), students);
  assert.deepEqual(reviewed(chemistry), ['Ananya I', 'Ishaan Gupta']);
  assert.deepEqual(absent(chemistry), [114, 124]);
  assert.deepEqual(marksOf(chemistry, 104), { part_a: 12, part_b: 23 }, 'Aarav Sharma of section A');
  assert.deepEqual(marksOf(chemistry, 121), { part_a: 18, part_b: 27 }, 'the other Aarav Sharma');
  assert.deepEqual(marksOf(chemistry, 128), { part_a: 18, part_b: 22 }, '"Reddy, Pranav"');
});

test('chemistry corrected file: swapped columns are read by their headers', () => {
  const corrected = parseChemistry(file('chemistry_marks_CORRECTED.csv'), students);
  assert.deepEqual(reviewed(corrected), ['Ananya I']);
  assert.deepEqual(marksOf(corrected, 101), { part_a: 11, part_b: 15 });
  assert.deepEqual(marksOf(corrected, 110), { part_a: 15, part_b: 24 });
  assert.equal(marksOf(corrected, 102), undefined, 'Karan Mehta is not in this file, so nothing is said about him');
});

test("the owner's rules", () => {
  const score = (subject, marks) => subjectResult(subject, { absent: false, marks });
  assert.deepEqual(score('physics', { q1: 8, q2: 4, q3: 8, q4: 4 }), { status: 'ok', score: 26 }, 'Q3 counts as 10');
  assert.deepEqual(score('chemistry', { part_a: 15, part_b: 24 }), { status: 'ok', score: 31.2 }, '39/50 shown out of 40');
  assert.deepEqual(subjectResult('physics', { absent: true, marks: {} }), { status: 'absent' });
  assert.deepEqual(subjectResult('physics', undefined), { status: 'pending' });
  const ranks = addRanks([{ complete: true, total: 50 }, { complete: true, total: 60 }, { complete: true, total: 50 }, { complete: false, total: 70, rank: null }]);
  assert.deepEqual(ranks.map((r) => r.rank), [2, 1, 2, null]);
});

test('marks typed on screen are checked', () => {
  assert.deepEqual(checkEdit('maths', { marks: { marks: 32.5 } }), { absent: false, marks: { marks: 32.5 } });
  assert.deepEqual(checkEdit('maths', { absent: true, marks: { marks: 10 } }), { absent: true, marks: {} });
  assert.throws(() => checkEdit('maths', { marks: { marks: 45 } }), /from 0 to 40/);
  assert.throws(() => checkEdit('physics', { marks: { q1: 5 } }), /Q2 must be a number/);
});

test('register photo: only clear, possible marks are suggested', async () => {
  const { checkRegister } = await import('../src/register.js');
  const students = [101, 102, 103, 104, 105, 106, 107, 108].map((roll_no) => ({ roll_no }));
  const read = (roll_no, written, unclear = false, note = '') => ({ roll_no, written, unclear, note });
  const result = checkRegister([
    read(101, '16'), read(102, '32.5'), read(103, 'Ab'),
    read(104, '27', true, 'another mark is crossed out'), read(105, '45'),
    read(106, '28'), read(106, '19'), read(107, '30'), read(141, '20'),
  ], students, 40);
  assert.deepEqual(result.suggestions, [{ roll_no: 101, value: 16 }, { roll_no: 102, value: 32.5 }, { roll_no: 103, value: 'ab' }, { roll_no: 107, value: 30 }]);
  assert.deepEqual(result.problems.map((p) => [p.roll_no, p.read, p.why]), [
    [104, '27', 'Not clear in the photo: another mark is crossed out.'],
    [105, '45', 'The mark is out of 40.'],
    [106, '28', 'This roll number is written more than once.'],
    [106, '19', 'This roll number is written more than once.'],
    [141, '20', 'This roll number is not in the student list.'],
  ]);
  assert.deepEqual(result.missing, [108]);
});

test('register photo: a roll number repeated in place of the next one is renumbered, with a note', async () => {
  const { checkRegister } = await import('../src/register.js');
  const read = (roll_no, written) => ({ roll_no, written, unclear: false });
  const students = [125, 126, 127, 128].map((roll_no) => ({ roll_no }));
  const result = checkRegister([read(125, '34'), read(126, '28'), read(126, '19'), read(128, '32.5')], students, 40);
  assert.deepEqual(result.suggestions.map((s) => [s.roll_no, s.value]), [[125, 34], [126, 28], [127, 19], [128, 32.5]]);
  assert.match(result.suggestions[2].note, /Written as roll 126.*Taken as 127/);
  assert.deepEqual([result.problems, result.missing], [[], []]);
  // When the next roll number has its own row, the repeat stays a question for the teacher.
  const unclear = checkRegister([read(126, '28'), read(126, '19'), read(127, '30')], students, 40);
  assert.deepEqual(unclear.problems.map((p) => p.roll_no), [126, 126]);
});
