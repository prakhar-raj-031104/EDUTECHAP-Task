import { useEffect, useState } from 'react';
import { api, title } from './api.js';
import Score from './Score.jsx';

// What a parent sees after opening their link, usually on a phone.
export default function ParentPage({ token }) {
  const [child, setChild] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api(`/parent/${token}`).then(setChild, (err) => setError(err.message));
  }, [token]);

  if (error) return <main className="report"><p className="error" role="alert">{error}</p></main>;
  if (!child) return <main className="report"><p className="muted">Loading the result…</p></main>;

  const subjects = Object.entries(child.subjects);
  return (
    <main className="report">
      <article className="report-sheet">
        <header className="report-head">
          <h1>{child.name}</h1>
          <p>Roll no. {child.roll_no}, Batch {child.batch}</p>
        </header>
        <div className="report-body">
          {subjects.map(([subject, result]) => (
            <div className="report-row" key={subject}>
              <span className="subject">{title(subject)}</span>
              <Score result={result} outOf={child.out_of} />
              {result.status === 'ok' && (
                <div className="bar" aria-hidden="true"><span style={{ width: `${(result.score / child.out_of) * 100}%` }} /></div>
              )}
            </div>
          ))}
          <div className="report-total">
            <div>
              <div className="label">Total</div>
              <div className="value">{child.total ?? '—'} <small>/ {subjects.length * child.out_of}</small></div>
            </div>
            <div>
              <div className="label">Rank</div>
              <div className="value">{child.rank ?? '—'}</div>
            </div>
          </div>
        </div>
      </article>
      {child.rank === null && <p className="muted">A rank is given once marks for all {subjects.length} subjects are in.</p>}
      <p className="muted">If a teacher corrects a mark, this page shows the new mark. Open the same link again to check.</p>
    </main>
  );
}
