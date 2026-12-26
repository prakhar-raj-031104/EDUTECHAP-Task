import { useEffect, useState } from 'react';
import { api } from './api.js';
import Score from './Score.jsx';

const title = (subject) => subject[0].toUpperCase() + subject.slice(1);

export default function ParentPage({ token }) {
  const [child, setChild] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api(`/parent/${token}`).then(setChild, (err) => setError(err.message));
  }, [token]);

  if (error) return <main className="parent"><p className="error" role="alert">{error}</p></main>;
  if (!child) return <main className="parent"><p>Loading…</p></main>;
  return (
    <main className="parent">
      <h1>{child.name}</h1>
      <p className="muted">Roll no. {child.roll_no} · Batch {child.batch}</p>
      <table>
        <tbody>
          {Object.entries(child.subjects).map(([subject, result]) => (
            <tr key={subject}><th>{title(subject)}</th><td><Score result={result} outOf={child.out_of} /></td></tr>
          ))}
          <tr><th>Total</th><td>{child.total ?? '—'}</td></tr>
          <tr><th>Rank</th><td>{child.rank ?? '—'}</td></tr>
        </tbody>
      </table>
    </main>
  );
}
