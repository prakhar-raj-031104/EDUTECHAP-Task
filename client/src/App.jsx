import { useCallback, useEffect, useState } from 'react';
import { api, title } from './api.js';
import EditScore from './EditScore.jsx';
import Login from './Login.jsx';
import RegisterEntry from './RegisterEntry.jsx';
import Score from './Score.jsx';
import UploadBox from './UploadBox.jsx';

function ResultsTable({ students, subjects, outOf, mayChange, onEdit }) {
  if (!students.length) return <p className="sheet empty">No students yet. The owner uploads the student list in “Upload marks”.</p>;
  return (
    <div className="sheet"><table>
      <thead><tr><th>Roll</th><th>Name</th><th>Batch</th>{subjects.map((s) => <th key={s}>{title(s)}</th>)}<th className="num">Total</th><th className="num">Rank</th><th>Parent link</th></tr></thead>
      <tbody>
        {students.map((student) => (
          <tr key={student.roll_no}>
            <td>{student.roll_no}</td><td className="name">{student.name}</td><td>{student.batch}</td>
            {subjects.map((subject) => (
              <td key={subject}>
                <Score result={student.subjects[subject]} outOf={outOf} />
                {mayChange(subject) && <button className="quiet" aria-label={`Edit ${title(subject)} marks of ${student.name}`} onClick={() => onEdit(student.roll_no, subject)}>Edit</button>}
              </td>
            ))}
            <td className="num">{student.total ?? '—'}</td><td className="num">{student.rank ?? '—'}</td>
            <td><a href={`/r/${student.token}`} target="_blank" rel="noreferrer">Open</a></td>
          </tr>
        ))}
      </tbody>
    </table></div>
  );
}

function ReviewTable({ review, mayChange, onEdit, onDismiss }) {
  if (!review.length) return <p className="sheet empty">Nothing needs review. Every row of the uploaded files was saved.</p>;
  return (
    <div className="sheet"><table>
      <thead><tr><th>Subject</th><th>Row in the file</th><th>Why it was not saved</th><th>What the file says</th><th><span className="muted">Decide</span></th></tr></thead>
      <tbody>
        {review.map((item) => (
          <tr key={item.id}>
            <td>{title(item.subject)}</td><td>{item.row_label}</td><td>{item.reason}</td>
            <td className="muted">{item.raw.filter((cell) => cell !== null && cell !== '').join(' | ')}</td>
            <td>{mayChange(item.subject) && (
              <span className="row">
                {item.roll_no && <button className="primary" onClick={() => onEdit(item.roll_no, item.subject)}>Enter marks</button>}
                <button onClick={() => onDismiss(item)}>Dismiss</button>
              </span>
            )}</td>
          </tr>
        ))}
      </tbody>
    </table></div>
  );
}

function ChangeLog({ audit }) {
  if (!audit.length) return <p className="sheet empty">No changes yet. Every upload and correction will be listed here.</p>;
  return (
    <div className="sheet"><table>
      <thead><tr><th>When</th><th>Who</th><th>How</th><th>Roll</th><th>Subject</th><th>Part</th><th>Old</th><th>New</th></tr></thead>
      <tbody>
        {audit.map((a) => (
          <tr key={a.id}>
            <td>{new Date(a.at).toLocaleString()}</td><td>{a.who}</td><td>{a.source}</td><td>{a.roll_no}</td>
            <td>{title(a.subject)}</td><td>{a.component}</td><td>{a.old_value ?? '—'}</td><td>{a.new_value}</td>
          </tr>
        ))}
      </tbody>
    </table></div>
  );
}

export default function App() {
  const [session, setSession] = useState(undefined); // undefined: checking, null: logged out, else { user, subjects, out_of }
  const [data, setData] = useState(null); // { students, review, audit }
  const [tab, setTab] = useState('results');
  const [editing, setEditing] = useState(null); // { rollNo, subject }
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const me = await api('/me');
      const [students, review, audit] = await Promise.all([api('/results'), api('/review'), api('/audit')]);
      setSession(me);
      setData({ students, review, audit });
      setError('');
    } catch (err) {
      if (err.status === 401) setSession(null);
      else setError(err.message);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  // Runs a change, then reloads. Any failure is shown at the top of the page.
  const change = (action) => action().then(load, (err) => setError(err.message));

  if (session === null) return <Login onLoggedIn={load} />;
  if (!session || !data) return <main className="page">{error ? <p className="error" role="alert">{error} <button onClick={load}>Try again</button></p> : <p className="muted">Loading…</p>}</main>;

  const { user, subjects, out_of: outOf } = session;
  const isOwner = user.role === 'owner';
  const mayChange = (subject) => isOwner || user.subject === subject;
  const edit = (rollNo, subject) => setEditing({ rollNo, subject });
  // Subjects with a single mark per student can be typed in from a paper register.
  const registers = Object.keys(subjects).filter((subject) => Object.keys(subjects[subject].parts).length === 1 && mayChange(subject));
  const tabs = {
    results: 'Results', upload: 'Upload marks',
    ...Object.fromEntries(registers.map((subject) => [subject, `${title(subject)} register`])),
    review: 'Needs review', audit: 'Change log',
  };
  const uploadable = ['physics', 'chemistry'].filter(mayChange);

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <h1>Test results</h1>
          <div className="who">
            <span>{user.name}</span>
            <button onClick={() => change(() => api('/logout', { method: 'POST' }))}>Log out</button>
          </div>
        </div>
      </header>
      <main className="page">
      <div className="tabs" role="tablist">
        {Object.entries(tabs).map(([key, text]) => (
          <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>
            {text}{key === 'review' && data.review.length > 0 && <span className="count">{data.review.length}</span>}
          </button>
        ))}
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      {tab === 'results' && <ResultsTable students={data.students} subjects={Object.keys(subjects)} outOf={outOf} mayChange={mayChange} onEdit={edit} />}
      {tab === 'upload' && (
        <section>
          {isOwner && <UploadBox label="Student list (students.csv)" kind="students" onSaved={load} />}
          {uploadable.map((subject) => <UploadBox key={subject} label={`${title(subject)} marks`} kind={subject} onSaved={load} />)}
          <p className="muted">Uploading the same file again is safe: only marks that changed are updated, and marks entered by hand are never overwritten. Marks kept in a paper register are typed in on that subject’s register tab.</p>
        </section>
      )}
      {tab === 'review' && (
        <ReviewTable review={data.review} mayChange={mayChange} onEdit={edit}
          onDismiss={(item) => change(() => api(`/review/${item.id}/dismiss`, { method: 'POST' }))} />
      )}
      {registers.includes(tab) && <RegisterEntry subject={tab} rules={subjects[tab]} students={data.students} onSaved={load} />}
      {tab === 'audit' && <ChangeLog audit={data.audit} />}

      {editing && (
        <EditScore
          student={data.students.find((s) => s.roll_no === editing.rollNo)} subject={editing.subject} rules={subjects[editing.subject]}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); }}
          onConflict={(message) => { setEditing(null); load().then(() => setError(message)); }}
        />
      )}
      </main>
    </>
  );
}
