import { useState } from 'react';
import { api, title } from './api.js';

// Entering a whole class from a paper register.
// The teacher chooses the photo of the register. The app can read the marks from it and put
// them in the boxes; entries it is not sure of are left empty with the reason shown.
// Nothing is saved until the teacher has checked the boxes against the photo and pressed Save.
export default function RegisterEntry({ subject, rules, students, onSaved }) {
  const [part, max] = Object.entries(rules.parts)[0];
  const [photo, setPhoto] = useState(null); // { file, url }
  const [typed, setTyped] = useState({}); // roll_no -> what is in the box
  const [reading, setReading] = useState(null); // what the app read from the photo: { filled, problems, missing }
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(0);
  const [busy, setBusy] = useState('');

  const stored = (student) => {
    const s = student.subjects[subject];
    return s.status === 'absent' ? 'ab' : String(s.marks[part] ?? '');
  };
  const value = (student) => typed[student.roll_no] ?? stored(student);
  const isAbsent = (text) => /^(ab|absent)$/i.test(text.trim());
  const problem = (text) => {
    const t = text.trim();
    if (t === '' || isAbsent(t)) return '';
    const n = Number(t);
    return Number.isFinite(n) && n >= 0 && n <= max ? '' : `Must be 0 to ${max}, or "ab"`;
  };
  const changed = students.filter((s) => value(s).trim() !== stored(s) && value(s).trim() !== '');
  const hasProblem = changed.some((s) => problem(value(s)));

  function choosePhoto(event) {
    const file = event.target.files[0];
    setPhoto(file ? { file, url: URL.createObjectURL(file) } : null);
    setReading(null);
    setError('');
  }

  async function readPhoto() {
    setBusy('reading');
    setError('');
    setSaved(0);
    try {
      const form = new FormData();
      form.append('file', photo.file);
      const { suggestions, problems, missing, reported } = await api(`/register/${subject}/read`, { method: 'POST', form });
      // Only fill boxes that are empty: marks already saved or typed are never replaced.
      const empty = new Set(students.filter((s) => value(s).trim() === '').map((s) => s.roll_no));
      const fill = suggestions.filter((s) => empty.has(s.roll_no));
      setTyped((now) => ({ ...now, ...Object.fromEntries(fill.map((s) => [s.roll_no, String(s.value)])) }));
      setReading({ filled: new Set(fill.map((s) => s.roll_no)), notes: new Map(fill.filter((s) => s.note).map((s) => [s.roll_no, s.note])), problems, missing, reported });
      await onSaved(); // the review list has changed
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  async function save() {
    setBusy('saving');
    setError('');
    const edits = changed.map((s) => {
      const text = value(s).trim();
      const absent = isAbsent(text);
      return { roll_no: s.roll_no, absent, marks: absent ? {} : { [part]: Number(text) }, version: s.subjects[subject].version };
    });
    try {
      await api(`/scores/${subject}`, { method: 'PUT', json: { edits } });
      setSaved(edits.length);
      setTyped({});
      setReading(null);
      await onSaved();
    } catch (err) {
      setSaved(0);
      setError(err.message);
      if (err.status === 409) await onSaved(); // show the latest marks next to what was typed
    } finally {
      setBusy('');
    }
  }

  const problemsFor = (roll) => reading?.problems.filter((p) => p.roll_no === roll) ?? [];
  const offList = reading?.problems.filter((p) => !students.some((s) => s.roll_no === p.roll_no)) ?? [];

  return (
    <section className="register">
      <div className="register-photo">
        <label>Photo of the {title(subject)} register
          <input type="file" accept="image/*" onChange={choosePhoto} />
        </label>
        {photo && <button className="primary" disabled={Boolean(busy)} onClick={readPhoto}>{busy === 'reading' ? 'Reading the photo…' : 'Read marks from this photo'}</button>}
        {reading && (
          <div className="reading" role="status">
            <p><b>{reading.filled.size} marks filled in from the photo.</b> Check each one against the photo, then save. Nothing is saved yet.</p>
            {reading.problems.length > 0 && <p>{reading.problems.length} {reading.problems.length === 1 ? 'entry was' : 'entries were'} left empty because the app was not sure. The reason is shown beside each.</p>}
            {offList.map((p) => <p key={`${p.roll_no}-${p.read}`}>Roll {p.roll_no} (“{p.read}”): {p.why}</p>)}
            {reading.missing.length > 0 && <p>Not found in the photo: roll {reading.missing.join(', ')}.</p>}
            {reading.reported > 0 && <p>{reading.reported} {reading.reported === 1 ? 'question is' : 'questions are'} now listed under “Needs review” until someone enters the mark.</p>}
          </div>
        )}
        {photo
          ? <img src={photo.url} alt={`The ${title(subject)} register`} />
          : <p className="muted">Choose the photo. The app can read the marks from it, or you can type them while looking at it. Struck-out, smudged and repeated entries are left for you to settle.</p>}
      </div>
      <div>
        <div className="sheet">
          <table>
            <thead><tr><th>Roll</th><th>Name</th><th>Mark out of {max}, or “ab”</th></tr></thead>
            <tbody>
              {students.map((s) => (
                <tr key={s.roll_no} className={problemsFor(s.roll_no).length ? 'unsure' : undefined}>
                  <td>{s.roll_no}</td><td className="name">{s.name}</td>
                  <td>
                    <input className="mark-input" inputMode="decimal" aria-label={`Mark of roll ${s.roll_no}, ${s.name}`}
                      aria-invalid={Boolean(problem(value(s)))} value={value(s)}
                      onChange={(e) => { setSaved(0); setTyped({ ...typed, [s.roll_no]: e.target.value }); }} />
                    {reading?.filled.has(s.roll_no) && value(s) !== stored(s) && <span className="from-photo">from the photo</span>}
                    {problem(value(s)) && <span className="field-error">{problem(value(s))}</span>}
                    {reading?.notes.has(s.roll_no) && value(s) !== stored(s) && <span className="unsure-note">{reading.notes.get(s.roll_no)}</span>}
                    {problemsFor(s.roll_no).map((p) => <span className="unsure-note" key={p.read}>Photo reads “{p.read}”. {p.why}</span>)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="register-save">
          {error && <p className="error" role="alert">{error}</p>}
          {saved > 0 && <p className="muted" role="status">Saved marks for {saved} {saved === 1 ? 'student' : 'students'}.</p>}
          <button className="primary" disabled={Boolean(busy) || !changed.length || hasProblem} onClick={save}>
            {busy === 'saving' ? 'Saving…' : changed.length ? `Save marks for ${changed.length} ${changed.length === 1 ? 'student' : 'students'}` : 'No changes to save'}
          </button>
        </div>
      </div>
    </section>
  );
}
