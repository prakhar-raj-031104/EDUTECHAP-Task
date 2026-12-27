import { useEffect, useRef, useState } from 'react';
import { api, partLabel, title } from './api.js';

// The dialog for correcting one student's marks in one subject.
// It sends back the version it started from, so the server can refuse the save
// if someone else changed these marks in the meantime (onConflict).
export default function EditScore({ student, subject, rules, onSaved, onConflict, onClose }) {
  const { parts, fullMarksFor = [] } = rules;
  const current = student.subjects[subject];
  const dialog = useRef(null);
  const [absent, setAbsent] = useState(current.status === 'absent');
  const [marks, setMarks] = useState(() => Object.fromEntries(Object.keys(parts).map((part) => [part, current.marks[part] ?? ''])));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // A real modal dialog: keeps keyboard focus inside and closes on Escape.
  useEffect(() => { dialog.current.showModal(); }, []);

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const numbers = Object.fromEntries(Object.entries(marks).map(([part, value]) => [part, value === '' ? null : Number(value)]));
    try {
      await api(`/scores/${subject}/${student.roll_no}`, { method: 'PUT', json: { absent, marks: numbers, version: current.version } });
      onSaved();
    } catch (err) {
      if (err.status === 409) return onConflict(err.message);
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="edit-title">
      <form className="stack" onSubmit={save}>
        <div>
          <h2 id="edit-title">{title(subject)} marks</h2>
          <p className="muted">{student.roll_no} {student.name}</p>
        </div>
        <label className="check"><input type="checkbox" checked={absent} onChange={(e) => setAbsent(e.target.checked)} /> Absent for this paper</label>
        {!absent && Object.entries(parts).map(([part, max]) => (
          <label key={part}>{partLabel(part)}, out of {max}
            <input type="number" inputMode="decimal" min="0" max={max} step="0.5" required value={marks[part]}
              onChange={(e) => setMarks({ ...marks, [part]: e.target.value })} />
            {fullMarksFor.includes(part) && <small>Enter the mark as checked. Everyone who wrote the paper is given full marks for this part.</small>}
          </label>
        ))}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row">
          <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save marks'}</button>
          <button type="button" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </dialog>
  );
}
