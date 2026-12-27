// The three promises about stored marks, checked against a real PostgreSQL database.
// Uses TEST_DATABASE_URL and empties its tables, so never point it at the live database.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, test } from 'node:test';
import pg from 'pg';
import { parseChemistry, parseStudents } from '../src/importers.js';
import { reportRegisterProblems, saveEdit, saveEdits, saveUpload } from '../src/save.js';

const url = process.env.TEST_DATABASE_URL;
const file = (name) => fs.readFileSync(new URL(`../../sample-data/${name}`, import.meta.url));
const students = parseStudents(file('students.csv'));
const upload = (db, name, who = 'Chemistry sir') =>
  saveUpload(db, 'chemistry', parseChemistry(file(name), students), { who, source: name });
const stored = async (db, roll) =>
  (await db.query("SELECT absent, marks, version FROM scores WHERE subject = 'chemistry' AND roll_no = $1", [roll])).rows[0];
const count = async (db, table) => (await db.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n;

let db;
before(async () => {
  if (!url) return;
  db = new pg.Client({ connectionString: url });
  await db.connect();
  await db.query(fs.readFileSync(new URL('../src/schema.sql', import.meta.url), 'utf8'));
  await db.query('TRUNCATE audit_log, review_items, scores, students');
  for (const s of students) await db.query('INSERT INTO students VALUES ($1, $2, $3, $4, $5)', [s.roll_no, s.name, s.batch, s.parent_email, `token-${s.roll_no}`]);
});
after(() => db?.end());

test('stored marks', { skip: !url && 'TEST_DATABASE_URL is not set' }, async (t) => {
  await t.test('uploading the same file twice doubles nothing', async () => {
    const first = await upload(db, 'chemistry_marks.csv');
    assert.deepEqual([first.added, first.changed, first.needs_review], [32, 0, 2]);
    const [scores, log] = [await count(db, 'scores'), await count(db, 'audit_log')];
    const second = await upload(db, 'chemistry_marks.csv');
    assert.deepEqual([second.added, second.changed, second.unchanged], [0, 0, 32]);
    assert.deepEqual([await count(db, 'scores'), await count(db, 'audit_log')], [scores, log]);
  });

  await t.test('the corrected file changes only what is different and deletes nobody', async () => {
    const result = await upload(db, 'chemistry_marks_CORRECTED.csv');
    assert.deepEqual([result.added, result.changed, result.unchanged], [2, 2, 29], 'adds Ishaan and Tejas, changes Harsha and Nikhil');
    assert.deepEqual((await stored(db, 102)).marks, { part_a: 20, part_b: 30 }, 'Karan Mehta is not in the file and keeps his marks');
    const { rows } = await db.query("SELECT old_value, new_value FROM audit_log WHERE roll_no = 119 AND source LIKE '%CORRECTED%'");
    assert.deepEqual(rows, [{ old_value: '6', new_value: '10' }], 'the log shows what changed');
  });

  await t.test('a second teacher editing from an old version is refused, not silently lost', async () => {
    const { version } = await stored(db, 101);
    await saveEdit(db, 'chemistry', 101, { marks: { part_a: 12, part_b: 15 }, version }, 'Teacher One');
    await assert.rejects(saveEdit(db, 'chemistry', 101, { marks: { part_a: 1, part_b: 1 }, version }, 'Teacher Two'), { status: 409 });
    assert.deepEqual((await stored(db, 101)).marks, { part_a: 12, part_b: 15 });
  });

  await t.test('a re-uploaded file does not overwrite marks entered by hand', async () => {
    const result = await upload(db, 'chemistry_marks.csv');
    assert.equal(result.kept_by_hand, 1);
    assert.deepEqual((await stored(db, 101)).marks, { part_a: 12, part_b: 15 });
    const { rows } = await db.query("SELECT reason FROM review_items WHERE roll_no = 101 AND NOT dismissed");
    assert.match(rows[0].reason, /entered by hand/);
  });

  await t.test('a register of typed marks is saved completely or not at all', async () => {
    const maths = async (roll) => (await db.query("SELECT absent, marks FROM scores WHERE subject = 'maths' AND roll_no = $1", [roll])).rows[0];
    const bad = [{ roll_no: 101, marks: { marks: 16 }, version: 0 }, { roll_no: 132, marks: { marks: 45 }, version: 0 }];
    await db.query('BEGIN');
    await assert.rejects(saveEdits(db, 'maths', bad, 'Maths sir'), /Roll 132: MARKS must be a number from 0 to 40/);
    await db.query('ROLLBACK');
    assert.equal(await maths(101), undefined, 'the good row was not saved either');
    await saveEdits(db, 'maths', [{ roll_no: 101, marks: { marks: 16 }, version: 0 }, { roll_no: 128, marks: { marks: 32.5 }, version: 0 }, { roll_no: 114, absent: true, version: 0 }], 'Maths sir');
    assert.deepEqual([await maths(101), await maths(128), await maths(114)],
      [{ absent: false, marks: { marks: 16 } }, { absent: false, marks: { marks: 32.5 } }, { absent: true, marks: {} }]);
  });

  await t.test('absent can be corrected to marks and back, and is logged', async () => {
    assert.equal((await stored(db, 114)).absent, true);
    await saveEdit(db, 'chemistry', 114, { marks: { part_a: 10, part_b: 20 }, version: 1 }, 'Owner');
    await saveEdit(db, 'chemistry', 114, { absent: true, version: 2 }, 'Owner');
    assert.deepEqual(await stored(db, 114), { absent: true, marks: {}, version: 3 });
    const { rows } = await db.query("SELECT new_value FROM audit_log WHERE roll_no = 114 AND subject = 'chemistry' AND component = 'attendance' ORDER BY id");
    assert.deepEqual(rows.map((r) => r.new_value), ['absent', 'present', 'absent']);
  });

  await t.test('what a register photo leaves unclear is reported in the review list', async () => {
    const students = (await db.query('SELECT roll_no, name FROM students')).rows;
    const check = {
      problems: [
        { roll_no: 101, read: '99', why: 'The mark is out of 40.' }, // already has Maths marks: not reported
        { roll_no: 132, read: '45', why: 'The mark is out of 40.' },
        { roll_no: 126, read: '28', why: 'This roll number is written more than once.' },
        { roll_no: 126, read: '19', why: 'This roll number is written more than once.' },
        { roll_no: 141, read: '20', why: 'This roll number is not in the student list.' },
      ],
      missing: [127],
    };
    const open = async () => (await db.query("SELECT roll_no, row_label, reason, raw FROM review_items WHERE subject = 'maths' AND NOT dismissed ORDER BY row_label")).rows;
    assert.equal(await reportRegisterProblems(db, 'maths', check, students), 4);
    await reportRegisterProblems(db, 'maths', check, students); // reading the photo again adds nothing
    const items = await open();
    assert.deepEqual(items.map((i) => [i.roll_no, i.reason]), [
      [126, 'This roll number is written more than once.'],
      [127, 'The register photo has no row for this student.'],
      [132, 'The mark is out of 40.'],
      [null, 'This roll number is not in the student list.'],
    ]);
    assert.deepEqual(items[0].raw, ['Roll 126: 28', 'Roll 126: 19']);
    await saveEdit(db, 'maths', 132, { marks: { marks: 35 }, version: 0 }, 'Maths sir');
    assert.equal((await open()).some((i) => i.roll_no === 132), false, 'entering the mark closes the question');
  });
});
