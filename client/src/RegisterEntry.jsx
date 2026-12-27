import { useState } from 'react';
import { api, title } from './api.js';

// Typing in a whole class from a paper register. The teacher chooses the photo of the
// register, sees it beside the list of students, types each mark and saves them together.
// The app does not read the photo itself: free text recognition misread several marks
// in testing, and a wrong mark that looks confirmed is worse than typing 36 numbers.
// The photo stays in the browser; it is not uploaded.
export default function RegisterEntry({ subject, rules, students, onSaved }) {
  const [part, max] = Object.entries(rules.parts)[0];
  const [photo, setPhoto] = useState(null);
  const [typed, setTyped] = useState({}); // roll_no -> what is in the box
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(0);
  const [busy, setBusy] = useState(false);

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

  async function save() {
    setBusy(true);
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
      await onSaved();
    } catch (err) {
      setSaved(0);
      setError(err.message);
      if (err.status === 409) await onSaved(); // show the latest marks next to what was typed
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="register">
      <div className="register-photo">
        <label>Photo of the {title(subject)} register
          <input type="file" accept="image/*" onChange={(e) => setPhoto(e.target.files[0] ? URL.createObjectURL(e.target.files[0]) : null)} />
        </label>
        {photo
          ? <img src={photo} alt={`The ${title(subject)} register`} />
          : <p className="muted">Choose the photo to see it here while you type. Check struck-out, smudged and repeated entries with the teacher before saving.</p>}
      </div>
      <div>
        <div className="sheet">
          <table>
            <thead><tr><th>Roll</th><th>Name</th><th>Mark out of {max}, or “ab”</th></tr></thead>
            <tbody>
              {students.map((s) => (
                <tr key={s.roll_no}>
                  <td>{s.roll_no}</td><td className="name">{s.name}</td>
                  <td>
                    <input className="mark-input" inputMode="decimal" aria-label={`Mark of roll ${s.roll_no}, ${s.name}`}
                      aria-invalid={Boolean(problem(value(s)))} value={value(s)}
                      onChange={(e) => { setSaved(0); setTyped({ ...typed, [s.roll_no]: e.target.value }); }} />
                    {problem(value(s)) && <span className="field-error">{problem(value(s))}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="register-save">
          {error && <p className="error" role="alert">{error}</p>}
          {saved > 0 && <p className="muted" role="status">Saved marks for {saved} {saved === 1 ? 'student' : 'students'}.</p>}
          <button className="primary" disabled={busy || !changed.length || hasProblem} onClick={save}>
            {busy ? 'Saving…' : changed.length ? `Save marks for ${changed.length} ${changed.length === 1 ? 'student' : 'students'}` : 'No changes to save'}
          </button>
        </div>
      </div>
    </section>
  );
}
