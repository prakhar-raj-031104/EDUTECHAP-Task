// Turn each teacher's file into: clean entries, absences, rows needing review,
// and warnings. Nothing here touches the database, so it is easy to test.
import { parse } from 'csv-parse/sync';
import XLSX from 'xlsx';
import { namesMatch } from './names.js';

const isAbsent = (v) => /^(ab|absent)$/i.test(String(v ?? '').trim());
const isBlank = (v) => v === null || v === undefined || String(v).trim() === '';

export function parseStudents(buffer) {
  const rows = parse(buffer, { bom: true, columns: true, trim: true, skip_empty_lines: true });
  return rows.map((r) => ({
    roll_no: Number(r.roll_no),
    name: r.name,
    batch: r.batch,
    parent_email: r.parent_email,
  }));
}

// ---------- Physics (Excel): Roll No, Student, Q1..Q4 (10 each), Total ----------

// Reads one question cell. Returns { value } or { odd: true, value } when we had
// to interpret it ("6+1", "-", letter "O"), or { bad: true } when we cannot.
function readCell(v) {
  if (typeof v === 'number') return { value: v };
  const s = String(v ?? '').trim();
  if (/^\d+(\.\d+)?$/.test(s)) return { value: Number(s) };
  if (/^\d+(\.\d+)?(\s*\+\s*\d+(\.\d+)?)+$/.test(s))
    return { odd: true, value: s.split('+').reduce((a, b) => a + Number(b), 0) };
  if (s === '-' || /^o$/i.test(s)) return { odd: true, value: 0 };
  return { bad: true };
}

export function parsePhysics(buffer, students) {
  const sheet = XLSX.read(buffer).Sheets[XLSX.read(buffer).SheetNames[0]];
  const grid = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null });
  const headerAt = grid.findIndex((r) => r.some((c) => /roll/i.test(String(c ?? ''))));
  if (headerAt === -1) throw new Error('Could not find the "Roll No" header row');
  const head = grid[headerAt].map((c) => String(c ?? '').trim().toLowerCase());
  const col = (name) => head.indexOf(name);
  const cRoll = col('roll no'), cName = col('student'), cTotal = col('total');
  const cQ = ['q1', 'q2', 'q3', 'q4'].map(col);

  const out = { entries: [], absences: [], review: [], warnings: [], seen: new Set() };
  const byRoll = new Map(students.map((s) => [s.roll_no, s]));
  const rowsByRoll = new Map();

  for (const row of grid.slice(headerAt + 1)) {
    const name = String(row[cName] ?? '').trim();
    const q = cQ.map((i) => row[i]);
    let roll = row[cRoll];
    // Divider and footer rows ("BATCH B", "Class avg") have no roll and no marks.
    if (isBlank(roll) && q.every(isBlank)) continue;
    const label = `${roll ?? '?'} ${name}`;
    const review = (reason) => out.review.push({ row_label: label, reason, raw: row });

    if (isBlank(roll)) {
      const hits = students.filter((s) => namesMatch(s.name, name));
      if (hits.length !== 1) { review('No roll number and the name is not a unique match'); continue; }
      roll = hits[0].roll_no;
      out.warnings.push(`${name}: roll number was missing, matched by name to ${roll}`);
    }
    roll = Number(roll);
    if (!byRoll.has(roll)) { review('Roll number is not in the student list'); continue; }
    if (!rowsByRoll.has(roll)) rowsByRoll.set(roll, []);
    rowsByRoll.get(roll).push({ row, q, label, review });
  }

  for (const [roll, list] of rowsByRoll) {
    out.seen.add(roll);
    if (list.length > 1) {
      list.forEach((r) => r.review('Same roll number appears more than once with different marks'));
      continue;
    }
    const { row, q, review } = list[0];
    if (q.some(isAbsent)) { out.absences.push(roll); continue; }
    if (q.every(isBlank)) { review('Row is blank: absent, or marks not entered yet?'); continue; }

    const cells = q.map(readCell);
    if (cells.some((c) => c.bad)) { review('A mark could not be read'); continue; }
    if (cells.some((c) => c.value < 0 || c.value > 10)) { review('A question mark is above 10'); continue; }
    const sum = cells.reduce((a, c) => a + c.value, 0);
    const teacherTotal = Number(row[cTotal]);
    // We only accept our reading of an odd cell if it agrees with the teacher's total.
    if (cells.some((c) => c.odd) && sum !== teacherTotal) { review('Unusual cell and the total does not confirm it'); continue; }
    if (sum !== teacherTotal)
      out.warnings.push(`Roll ${roll}: teacher's total says ${row[cTotal]}, the questions add up to ${sum}. Using ${sum}.`);
    cells.forEach((c, i) => out.entries.push({ roll_no: roll, component: `q${i + 1}`, value: c.value }));
  }
  return out;
}

// ---------- Chemistry (CSV): NAME, SEC, PART A /20, PART B /30, TOT ----------
// Columns are found by header text because the corrected file swaps them.

export function parseChemistry(buffer, students) {
  const grid = parse(buffer, { bom: true, skip_empty_lines: true });
  const head = grid[0].map((h) => h.trim().toUpperCase());
  const col = (text) => head.findIndex((h) => h.startsWith(text));
  const cName = col('NAME'), cSec = col('SEC'), cA = col('PART A'), cB = col('PART B'), cTot = col('TOT');
  if ([cName, cA, cB].includes(-1)) throw new Error('Chemistry file needs NAME, PART A and PART B columns');

  const out = { entries: [], absences: [], review: [], warnings: [], seen: new Set() };
  const rows = grid.slice(1).map((r) => ({
    r, name: r[cName].trim(), sec: (r[cSec] ?? '').trim().toUpperCase(),
  }));

  // Who could each row be? Same name (loosely) and same section if one is given.
  for (const x of rows)
    x.candidates = students.filter((s) => namesMatch(s.name, x.name) && (!x.sec || s.batch === x.sec));
  // Pass 1: rows with exactly one possible student.
  const taken = new Set();
  for (const x of rows) if (x.candidates.length === 1) { x.roll = x.candidates[0].roll_no; taken.add(x.roll); }
  // Pass 2: if all but one candidate is already taken, it must be the remaining one.
  for (const x of rows) {
    if (x.roll) continue;
    const left = x.candidates.filter((s) => !taken.has(s.roll_no));
    if (x.candidates.length > 1 && left.length === 1) {
      x.roll = left[0].roll_no; taken.add(x.roll);
      out.warnings.push(`"${x.name}" (section blank) matched to roll ${x.roll} because the other student with that name already has a row`);
    }
  }

  for (const x of rows) {
    const review = (reason) => out.review.push({ row_label: x.name, reason, raw: x.r });
    if (!x.roll) {
      review(x.candidates.length ? `Name could be any of: ${x.candidates.map((s) => `${s.roll_no} ${s.name}`).join(', ')}` : 'Name is not in the student list');
      continue;
    }
    out.seen.add(x.roll);
    const a = x.r[cA], b = x.r[cB];
    if (isAbsent(a) || isAbsent(b)) { out.absences.push(x.roll); continue; }
    const na = Number(a), nb = Number(b);
    if (isBlank(a) || isBlank(b) || Number.isNaN(na) || Number.isNaN(nb)) { review('A mark is missing or not a number'); continue; }
    if (na < 0 || na > 20 || nb < 0 || nb > 30) { review('A mark is above the maximum for its part (A is /20, B is /30)'); continue; }
    if (cTot !== -1 && Number(x.r[cTot]) !== na + nb)
      out.warnings.push(`${x.name}: teacher's total says ${x.r[cTot]}, the parts add up to ${na + nb}. Using ${na + nb}.`);
    out.entries.push({ roll_no: x.roll, component: 'part_a', value: na });
    out.entries.push({ roll_no: x.roll, component: 'part_b', value: nb });
  }
  return out;
}
