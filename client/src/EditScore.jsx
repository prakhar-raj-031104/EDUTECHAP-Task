import { useState } from 'react';
import { api, partLabel, title } from './api.js';

// The form for correcting one student's marks in one subject.
// It sends back the version it started from, so the server can refuse the save
// if someone else changed these marks in the meantime (onConflict).
export default function EditScore({ student, subject, parts, onSaved, onConflict, onClose }) {
  const current = student.subjects[subject];
  const [absent, setAbsent] = useState(current.status === 'absent');
  const [marks, setMarks] = useState(() => Object.fromEntries(Object.keys(parts).map((part) => [part, current.marks[part] ?? ''])));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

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
    <div className="overlay">
      <form className="card stack dialog" onSubmit={save}>
        <b>{title(subject)}: {student.roll_no} {student.name}</b>
        <label className="row"><input type="checkbox" checked={absent} onChange={(e) => setAbsent(e.target.checked)} /> Absent</label>
        {!absent && Object.entries(parts).map(([part, max]) => (
          <label key={part}>{partLabel(part)} (out of {max})
            <input type="number" min="0" max={max} step="0.5" required value={marks[part]}
              onChange={(e) => setMarks({ ...marks, [part]: e.target.value })} />
          </label>
        ))}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row">
          <button className="on" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
          <button type="button" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </div>
  );
}
