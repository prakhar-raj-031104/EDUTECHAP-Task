// Reading a photo of a paper register.
// An AI model copies out what is written; the checks below decide which entries are safe to
// suggest. Nothing here saves a mark: the teacher sees the suggestions beside the photo and saves.
import { UserError } from './errors.js';

const MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const PROMPT = `This is a photo of a handwritten class register: roll numbers, each with a mark beside it.
Copy out every row, in the order written, including rows whose roll number repeats.
- "written": the mark exactly as written, e.g. "27", "32.5", "Ab". Write a half as ".5".
- If a mark is crossed out and another is written beside it, give the one that is not crossed out and set "unclear" to true.
- If any part of the mark is hidden, smudged or hard to read, set "unclear" to true and put only what you can read in "written".
- "note": a few words on why it is unclear, otherwise empty.
Do not correct, guess or leave out anything.`;
const SCHEMA = {
  type: 'ARRAY',
  items: {
    type: 'OBJECT',
    properties: { roll_no: { type: 'INTEGER' }, written: { type: 'STRING' }, unclear: { type: 'BOOLEAN' }, note: { type: 'STRING' } },
    required: ['roll_no', 'written', 'unclear'],
  },
};

// Sends the photo to the model and returns the rows it read: [{ roll_no, written, unclear, note }].
export async function readPhoto(image, mimeType) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new UserError('Reading marks from a photo is not set up on this site. Please type the marks in.', 503);
  if (!/^image\/(jpeg|png|webp)$/.test(mimeType)) throw new UserError('Choose a photo (JPG or PNG) of the register.');

  let response;
  try {
    response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      signal: AbortSignal.timeout(25_000),
      body: JSON.stringify({
        contents: [{ parts: [{ inline_data: { mime_type: mimeType, data: image.toString('base64') } }, { text: PROMPT }] }],
        generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: SCHEMA },
      }),
    });
  } catch (err) {
    console.error('Register photo: the request failed:', err.message);
    throw new UserError('The photo could not be read just now. Try again, or type the marks in.', 502);
  }
  const body = await response.json().catch(() => null);
  const text = body?.candidates?.[0]?.content?.parts?.[0]?.text;
  let rows;
  try { rows = JSON.parse(text); } catch { rows = null; }
  if (!response.ok || !Array.isArray(rows)) {
    console.error('Register photo: unexpected answer', response.status, JSON.stringify(body)?.slice(0, 500));
    throw new UserError(response.status === 429
      ? 'The photo reader is busy. Wait a minute and try again, or type the marks in.'
      : 'The photo could not be read. Try a sharper photo, or type the marks in.', 502);
  }
  return rows;
}

// Decides what to do with each row the model read. Returns
//   suggestions: [{ roll_no, value, note }]   value is a number or 'ab'; safe to put in the box.
//                note is set when the app worked out the roll number itself (see renumberRepeats)
//   problems:    [{ roll_no, read, why }] left empty for the teacher to settle
//   missing:     roll numbers on the student list that the photo has no row for
export function checkRegister(rows, students, max) {
  const onList = new Set(students.map((s) => s.roll_no));
  rows = renumberRepeats(rows, onList);
  const times = new Map();
  for (const row of rows) times.set(row.roll_no, (times.get(row.roll_no) ?? 0) + 1);

  const suggestions = [];
  const problems = [];
  for (const row of rows) {
    const read = String(row.written ?? '').trim();
    const problem = (why) => problems.push({ roll_no: row.roll_no, read, why });
    const suggest = (value) => suggestions.push({ roll_no: row.roll_no, value, ...(row.assumed && { note: row.assumed }) });
    const number = Number(read.replace('½', '.5'));
    if (!onList.has(row.roll_no)) problem('This roll number is not in the student list.');
    else if (times.get(row.roll_no) > 1) problem('This roll number is written more than once.');
    else if (row.unclear) problem(row.note ? `Not clear in the photo: ${row.note}.` : 'Not clear in the photo.');
    else if (/^ab(sent)?$/i.test(read)) suggest('ab');
    else if (read === '' || !Number.isFinite(number)) problem('This is not a mark.');
    else if (number < 0 || number > max) problem(`The mark is out of ${max}.`);
    else suggest(number);
  }
  const missing = [...onList].filter((roll) => !times.has(roll)).sort((a, b) => a - b);
  return { suggestions, problems, missing };
}

// A teacher writing roll numbers down a page sometimes repeats one and so skips the next:
// "126, 126, 128" where 127 was meant. When a roll number is written twice in a row and the
// next roll number is on the list but nowhere in the photo, the second row is taken as that
// next student. The teacher is told, and still checks it before saving.
function renumberRepeats(rows, onList) {
  const written = new Set(rows.map((row) => row.roll_no));
  const count = (roll) => rows.filter((row) => row.roll_no === roll).length;
  return rows.map((row, i) => {
    const next = row.roll_no + 1;
    const repeatsPrevious = i > 0 && rows[i - 1].roll_no === row.roll_no && count(row.roll_no) === 2;
    if (!repeatsPrevious || !onList.has(next) || written.has(next)) return row;
    return { ...row, roll_no: next, assumed: `Written as roll ${row.roll_no} in the register. Taken as ${next}, because ${row.roll_no} is written twice and ${next} is missing.` };
  });
}
