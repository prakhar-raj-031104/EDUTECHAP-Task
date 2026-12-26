import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import Score from './Score.jsx';
import UploadBox from './UploadBox.jsx';

const title = (subject) => subject[0].toUpperCase() + subject.slice(1);

function ResultsTable({ results }) {
  const subjects = Object.keys(results.students[0]?.subjects ?? {});
  if (!results.students.length) return <p className="muted">No students yet. Start in “Upload marks”.</p>;
  return (
    <table>
      <thead><tr><th>Roll</th><th>Name</th><th>Batch</th>{subjects.map((s) => <th key={s}>{title(s)}</th>)}<th>Total</th><th>Rank</th><th>Parent link</th></tr></thead>
      <tbody>
        {results.students.map((r) => (
          <tr key={r.roll_no}>
            <td>{r.roll_no}</td><td>{r.name}</td><td>{r.batch}</td>
            {subjects.map((s) => <td key={s}><Score result={r.subjects[s]} outOf={results.out_of} /></td>)}
            <td>{r.total ?? '—'}</td><td>{r.rank ?? '—'}</td>
            <td><a href={`/r/${r.token}`} target="_blank" rel="noreferrer">Open</a></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ReviewTable({ review }) {
  if (!review.length) return <p className="muted">Nothing needs review.</p>;
  return (
    <table>
      <thead><tr><th>Subject</th><th>Row in the file</th><th>Why it was not saved</th><th>What the file says</th></tr></thead>
      <tbody>
        {review.map((item) => (
          <tr key={item.id}>
            <td>{title(item.subject)}</td><td>{item.row_label}</td><td>{item.reason}</td>
            <td className="muted">{item.raw.filter((cell) => cell !== null && cell !== '').join(' | ')}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ChangeLog({ audit }) {
  if (!audit.length) return <p className="muted">No changes yet.</p>;
  return (
    <table>
      <thead><tr><th>When</th><th>Who</th><th>File</th><th>Roll</th><th>Subject</th><th>Part</th><th>Old</th><th>New</th></tr></thead>
      <tbody>
        {audit.map((a) => (
          <tr key={a.id}>
            <td>{new Date(a.at).toLocaleString()}</td><td>{a.who}</td><td>{a.source}</td><td>{a.roll_no}</td>
            <td>{title(a.subject)}</td><td>{a.component}</td><td>{a.old_value ?? '—'}</td><td>{a.new_value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function App() {
  const [tab, setTab] = useState('results');
  const [who, setWho] = useState('');
  const [data, setData] = useState(null); // { results, review, audit }
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [results, review, audit] = await Promise.all([api('/results'), api('/review'), api('/audit')]);
      setData({ results, review, audit });
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const tabs = { results: 'Results', upload: 'Upload marks', review: `Needs review${data ? ` (${data.review.length})` : ''}`, audit: 'Change log' };
  return (
    <main>
      <h1>Test results</h1>
      <nav>
        {Object.entries(tabs).map(([key, text]) => (
          <button key={key} className={tab === key ? 'on' : ''} onClick={() => setTab(key)}>{text}</button>
        ))}
      </nav>
      {error && <p className="error" role="alert">{error} <button onClick={load}>Try again</button></p>}

      {tab === 'upload' && (
        <section>
          <label>Your name <input value={who} onChange={(e) => setWho(e.target.value)} placeholder="e.g. Physics sir" /></label>
          <UploadBox label="1. Student list (students.csv)" kind="students" who={who} onSaved={load} />
          <UploadBox label="2. Physics marks (Excel)" kind="physics" who={who} onSaved={load} />
          <UploadBox label="3. Chemistry marks (CSV)" kind="chemistry" who={who} onSaved={load} />
          <p className="muted">Uploading the same file again is safe. Only marks that changed are updated.</p>
        </section>
      )}
      {!data && !error && <p>Loading…</p>}
      {data && tab === 'results' && <ResultsTable results={data.results} />}
      {data && tab === 'review' && <ReviewTable review={data.review} />}
      {data && tab === 'audit' && <ChangeLog audit={data.audit} />}
    </main>
  );
}
