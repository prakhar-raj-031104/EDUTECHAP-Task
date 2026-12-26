// Reads each file exactly as the institute sends it. Nothing here touches the database.
//
// Every subject goes through the same two steps:
//   1. a reader finds the rows and works out which student each row belongs to;
//   2. judge() decides for each row: save it, mark absent, or ask a person.
// The app never guesses: a row it is not sure about goes to the review list.
import { parse } from 'csv-parse/sync';
import readXlsxFile from 'read-excel-file/node';
import { SUBJECTS } from './config.js';
import { UserError } from './errors.js';
import { namesMatch } from './names.js';
import { pretty, sum } from './rules.js';

const text = (v) => String(v ?? '').trim();
const isBlank = (v) => text(v) === '';
const isAbsent = (v) => /^(ab|absent)$/i.test(text(v));

// Finds columns by the start of their header text, so the order of columns never matters.
function findColumns(headerRow, wanted) {
  const headers = (headerRow ?? []).map((h) => text(h).toLowerCase());
  const at = {};
  for (const [key, start] of Object.entries(wanted)) at[key] = headers.findIndex((h) => h.startsWith(start));
  const missing = Object.keys(at).filter((key) => at[key] === -1).map((key) => `"${wanted[key]}"`);
  if (missing.length) throw new UserError(`This file has no column starting with ${missing.join(', ')}.`);
  return at;
}

const pick = (row, columns, keys) => Object.fromEntries(keys.map((key) => [key, row[columns[key]]]));

// Reads one mark. `odd` means we had to interpret it: "6+1", "-" or the letter O for zero.
const NUMBER = /^\d+(\.\d+)?$/;
function readMark(cell) {
  const s = text(cell);
  if (NUMBER.test(s)) return { value: Number(s) };
  const pieces = s.split('+').map(text);
  if (pieces.length > 1 && pieces.every((p) => NUMBER.test(p))) return { value: sum(pieces.map(Number)), odd: true };
  if (s === '-' || /^o$/i.test(s)) return { value: 0, odd: true };
  return null;
}

// Takes rows from a reader: [{ label, raw, cells: { part: cell }, total, roll | problem, note? }]
// Returns  rows     records ready to save: [{ roll_no, absent, marks, label, raw }]
//          review   rows a person must decide about: [{ roll_no, row_label, reason, raw }]
//          warnings things we did on our own that the uploader should know
function judge(subject, rows, students) {
  const maxOf = SUBJECTS[subject].parts;
  const out = { rows: [], review: [], warnings: [] };
  const review = (row, reason, raw = row.raw) =>
    out.review.push({ roll_no: row.roll ?? null, row_label: row.label, reason, raw });
  const save = (row, absent, marks) => out.rows.push({ roll_no: row.roll, absent, marks, label: row.label, raw: row.raw });

  for (const row of rows) if (!row.roll) review(row, row.problem);
  const byRoll = Map.groupBy(rows.filter((row) => row.roll), (row) => row.roll);

  for (const [row, ...copies] of byRoll.values()) {
    if (copies.length) {
      const allRows = [row, ...copies].flatMap((copy, i) => (i ? ['and', ...copy.raw] : copy.raw));
      review(row, 'This student appears more than once in the file.', allRows);
      continue;
    }
    const cells = Object.values(row.cells);
    if (cells.some(isAbsent)) { save(row, true, {}); continue; }
    if (cells.every(isBlank)) { review(row, 'No marks in this row: absent, or not entered yet?'); continue; }

    const marks = {};
    let problem;
    let odd = false;
    for (const [part, cell] of Object.entries(row.cells)) {
      const mark = readMark(cell);
      if (!mark) problem = isBlank(cell) ? `${pretty(part)} is empty.` : `${pretty(part)} says "${text(cell)}", which is not a mark.`;
      else if (mark.value > maxOf[part]) problem = `${pretty(part)} is ${mark.value}, but it is out of ${maxOf[part]}.`;
      else { marks[part] = mark.value; odd ||= Boolean(mark.odd); }
    }
    if (problem) { review(row, problem); continue; }

    // The teacher's total is never used as a mark, only as a cross-check.
    const total = sum(Object.values(marks));
    const totalAgrees = Number(row.total) === total;
    if (odd && !totalAgrees) { review(row, 'A mark is written in an unusual way and the total does not confirm how we read it.'); continue; }
    if (!totalAgrees) out.warnings.push(`${row.label}: the file's total says ${text(row.total)}, the marks add up to ${total}. Using ${total}.`);
    if (row.note) out.warnings.push(row.note);
    save(row, false, marks);
  }

  const missing = students.filter((s) => !byRoll.has(s.roll_no)).map((s) => `${s.roll_no} ${s.name}`);
  if (missing.length) out.warnings.push(`Not in this file, so left as they were: ${missing.join(', ')}.`);
  return out;
}

// students.csv: roll_no, name, batch, parent_email
export function parseStudents(buffer) {
  const [header, ...lines] = parse(buffer, { bom: true, skip_empty_lines: true });
  const at = findColumns(header, { roll_no: 'roll', name: 'name', batch: 'batch', parent_email: 'parent' });
  const students = lines.map((line, i) => {
    const s = pick(line, at, Object.keys(at));
    const roll_no = Number(text(s.roll_no));
    if (!Number.isInteger(roll_no) || roll_no <= 0 || isBlank(s.name))
      throw new UserError(`Line ${i + 2} of the student list needs a roll number and a name.`);
    return { roll_no, name: text(s.name), batch: text(s.batch).toUpperCase(), parent_email: text(s.parent_email) || null };
  });
  if (!students.length) throw new UserError('The student list is empty.');
  if (new Set(students.map((s) => s.roll_no)).size !== students.length)
    throw new UserError('The same roll number appears twice in the student list.');
  return students;
}

// Physics (Excel): title lines, then Roll No | Student | Q1..Q4 | Total, with divider and footer rows.
export async function parsePhysics(buffer, students) {
  const [{ data: grid }] = await readXlsxFile(buffer);
  const headerAt = grid.findIndex((row) => row.some((cell) => /^roll/i.test(text(cell))));
  const at = findColumns(grid[headerAt], { roll: 'roll', name: 'student', q1: 'q1', q2: 'q2', q3: 'q3', q4: 'q4', total: 'total' });
  const parts = Object.keys(SUBJECTS.physics.parts);
  const onList = new Set(students.map((s) => s.roll_no));

  const rows = [];
  for (const raw of grid.slice(headerAt + 1)) {
    const cells = pick(raw, at, parts);
    const name = text(raw[at.name]);
    const roll = text(raw[at.roll]);
    if (!roll && Object.values(cells).every(isBlank)) continue; // "BATCH B", "Class avg", blank lines

    const row = { label: `${roll || 'No roll no.'} ${name}`, raw, cells, total: raw[at.total] };
    if (roll) {
      if (onList.has(Number(roll))) row.roll = Number(roll);
      else row.problem = 'This roll number is not in the student list.';
    } else {
      const matches = students.filter((s) => namesMatch(s.name, name));
      if (matches.length === 1) {
        row.roll = matches[0].roll_no;
        row.note = `${name}: no roll number in the file, matched by name to roll ${row.roll}.`;
      } else row.problem = 'No roll number, and the name does not point to exactly one student.';
    }
    rows.push(row);
  }
  return judge('physics', rows, students);
}

// Chemistry (CSV): NAME | SEC | PART A /20 | PART B /30 | TOT. No roll numbers, so students are found by name.
export function parseChemistry(buffer, students) {
  const [header, ...lines] = parse(buffer, { bom: true, skip_empty_lines: true });
  const at = findColumns(header, { name: 'name', section: 'sec', part_a: 'part a', part_b: 'part b', total: 'tot' });
  const parts = Object.keys(SUBJECTS.chemistry.parts);

  const rows = lines.map((raw) => {
    const name = text(raw[at.name]);
    const section = text(raw[at.section]).toUpperCase();
    // Who could this row be? A matching name, in the same section when the file gives one.
    const candidates = students.filter((s) => namesMatch(s.name, name) && (!section || s.batch === section));
    return { label: name, raw, cells: pick(raw, at, parts), total: raw[at.total], candidates };
  });

  // First, rows that can only be one student.
  const taken = new Set();
  for (const row of rows) {
    if (row.candidates.length === 1) taken.add((row.roll = row.candidates[0].roll_no));
  }
  // Then rows with several candidates where all but one already have their own row.
  for (const row of rows) {
    if (row.roll) continue;
    const free = row.candidates.filter((s) => !taken.has(s.roll_no));
    if (free.length === 1) {
      taken.add((row.roll = free[0].roll_no));
      row.note = `"${row.label}" could be more than one student; matched to roll ${row.roll} because the others already have a row.`;
    } else if (row.candidates.length) {
      row.problem = `This could be any of: ${row.candidates.map((s) => `${s.roll_no} ${s.name}`).join(', ')}.`;
    } else row.problem = 'This name is not in the student list.';
  }
  return judge('chemistry', rows, students);
}
