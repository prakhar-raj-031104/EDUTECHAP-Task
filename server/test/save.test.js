// The three promises about stored marks, checked against a real PostgreSQL database.
// Uses TEST_DATABASE_URL and empties its tables, so never point it at the live database.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { after, before, test } from 'node:test';
import pg from 'pg';
import { parseChemistry, parseStudents } from '../src/importers.js';
import { saveEdit, saveUpload } from '../src/save.js';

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

  await t.test('absent can be corrected to marks and back, and is logged', async () => {
    assert.equal((await stored(db, 114)).absent, true);
    await saveEdit(db, 'chemistry', 114, { marks: { part_a: 10, part_b: 20 }, version: 1 }, 'Owner');
    await saveEdit(db, 'chemistry', 114, { absent: true, version: 2 }, 'Owner');
    assert.deepEqual(await stored(db, 114), { absent: true, marks: {}, version: 3 });
    const { rows } = await db.query("SELECT new_value FROM audit_log WHERE roll_no = 114 AND component = 'attendance' ORDER BY id");
    assert.deepEqual(rows.map((r) => r.new_value), ['absent', 'present', 'absent']);
  });
});
