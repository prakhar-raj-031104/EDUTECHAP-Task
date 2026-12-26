import { useEffect, useState } from 'react';
import Score from './Score.jsx';

export default function ParentPage({ token }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(`/api/parent/${token}`)
      .then(async (r) => (r.ok ? setData(await r.json()) : setError((await r.json()).error)))
      .catch(() => setError('Could not load the result. Please try again.'));
  }, [token]);

  if (error) return <main className="parent"><p className="error">{error}</p></main>;
  if (!data) return <main className="parent"><p>Loading…</p></main>;
  return (
    <main className="parent">
      <h1>{data.name}</h1>
      <p className="muted">Roll no. {data.roll_no} · Batch {data.batch}</p>
      <table>
        <tbody>
          <tr><th>Physics</th><td><Score s={data.subjects.physics} /></td></tr>
          <tr><th>Chemistry</th><td><Score s={data.subjects.chemistry} /></td></tr>
          <tr><th>Total</th><td>{data.total ?? '—'}</td></tr>
          <tr><th>Rank</th><td>{data.rank ?? '—'}</td></tr>
        </tbody>
      </table>
    </main>
  );
}
