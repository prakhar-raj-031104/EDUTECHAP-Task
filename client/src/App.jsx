import { useEffect, useState } from 'react';
import Score from './Score.jsx';

const getJson = (url) => fetch(url).then((r) => r.json());

function UploadBox({ label, kind, who, onDone }) {
  const [result, setResult] = useState(null);
  async function send(e) {
    const file = e.target.files[0];
    if (!file) return;
    const body = new FormData();
    body.append('who', who);
    body.append('file', file);
    const r = await fetch(`/api/upload/${kind}`, { method: 'POST', body });
    setResult(await r.json());
    e.target.value = '';
    onDone();
  }
  return (
    <div className="card">
      <label><b>{label}</b><br /><input type="file" onChange={send} /></label>
      {result?.error && <p className="error">{result.error}</p>}
      {result && !result.error && (
        <div className="muted">
          {result.students !== undefined
            ? <p>{result.students} students saved.</p>
            : <p>{result.added} added, {result.changed} changed, {result.unchanged} unchanged, {result.absent} absent, {result.needs_review} need review.</p>}
          <ul>{result.warnings?.map((w) => <li key={w}>{w}</li>)}</ul>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [tab, setTab] = useState('results');
  const [who, setWho] = useState('Owner');
  const [results, setResults] = useState([]);
  const [review, setReview] = useState([]);
  const [audit, setAudit] = useState([]);

  const reload = () => {
    getJson('/api/results').then(setResults);
    getJson('/api/review').then(setReview);
    getJson('/api/audit').then(setAudit);
  };
  useEffect(reload, []);

  const tabs = { results: 'Results', upload: 'Upload marks', review: `Needs review (${review.length})`, audit: 'Change log' };
  return (
    <main>
      <h1>Test results</h1>
      <nav>
        {Object.entries(tabs).map(([key, text]) => (
          <button key={key} className={tab === key ? 'on' : ''} onClick={() => setTab(key)}>{text}</button>
        ))}
      </nav>

      {tab === 'upload' && (
        <section>
          <label>Your name <input value={who} onChange={(e) => setWho(e.target.value)} /></label>
          <UploadBox label="1. Student list (students.csv)" kind="students" who={who} onDone={reload} />
          <UploadBox label="2. Physics marks (Excel)" kind="physics" who={who} onDone={reload} />
          <UploadBox label="3. Chemistry marks (CSV)" kind="chemistry" who={who} onDone={reload} />
          <p className="muted">Uploading the same file again is safe. Only marks that changed are updated.</p>
        </section>
      )}

      {tab === 'results' && (
        <table>
          <thead><tr><th>Roll</th><th>Name</th><th>Batch</th><th>Physics</th><th>Chemistry</th><th>Total</th><th>Rank</th><th>Parent link</th></tr></thead>
          <tbody>
            {results.map((r) => (
              <tr key={r.roll_no}>
                <td>{r.roll_no}</td><td>{r.name}</td><td>{r.batch}</td>
                <td><Score s={r.subjects.physics} /></td>
                <td><Score s={r.subjects.chemistry} /></td>
                <td>{r.total ?? '—'}</td><td>{r.rank ?? '—'}</td>
                <td><a href={`/r/${r.token}`} target="_blank" rel="noreferrer">Open</a></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {tab === 'review' && (
        <table>
          <thead><tr><th>Subject</th><th>Row in the file</th><th>Why it was not imported</th><th>What the file says</th></tr></thead>
          <tbody>
            {review.map((r) => (
              <tr key={r.id}><td>{r.subject}</td><td>{r.row_label}</td><td>{r.reason}</td><td className="muted">{r.raw.filter((c) => c !== null && c !== '').join(' | ')}</td></tr>
            ))}
          </tbody>
        </table>
      )}

      {tab === 'audit' && (
        <table>
          <thead><tr><th>When</th><th>Who</th><th>File</th><th>Roll</th><th>Subject</th><th>Part</th><th>Old</th><th>New</th></tr></thead>
          <tbody>
            {audit.map((a) => (
              <tr key={a.id}><td>{new Date(a.at).toLocaleString()}</td><td>{a.who}</td><td>{a.source}</td><td>{a.roll_no}</td><td>{a.subject}</td><td>{a.component}</td><td>{a.old_value ?? '—'}</td><td>{a.new_value}</td></tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
