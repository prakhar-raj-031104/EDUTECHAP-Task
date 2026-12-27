import { useEffect, useState } from 'react';
import { api, title } from './api.js';
import Score from './Score.jsx';

// What a parent sees after opening their link, usually on a phone.
export default function ParentPage({ token }) {
  const [child, setChild] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api(`/parent/${token}`, { started: window.parentResult }).then(setChild, (err) => setError(err.message));
    window.parentResult = null; // a response can be read only once
  }, [token]);

  if (error) return <main className="report"><p className="error" role="alert">{error}</p></main>;
  // While loading, the page already has its final shape, so nothing jumps when the marks arrive.
  if (!child) return (
    <main className="report" aria-busy="true" aria-label="Loading the result">
      <header className="report-head"><p>Test result</p><h1 className="ghost-line" /><p className="ghost-line short" /></header>
      <section className="report-total"><div className="ghost-box" /><div className="ghost-box" /></section>
      <section className="report-subjects ghost-box tall" />
    </main>
  );

  const subjects = Object.entries(child.subjects);
  return (
    <main className="report">
      <header className="report-head">
        <p>Test result</p>
        <h1>{child.name}</h1>
        <p>Roll no. {child.roll_no}, Batch {child.batch}</p>
      </header>
      <section className="report-total">
        <div>
          <div className="label">Total</div>
          <div className="value">{child.total ?? '—'} <small>out of {subjects.length * child.out_of}</small></div>
        </div>
        <div className={child.rank === null ? 'rank-box' : 'rank-box has'}>
          <div className="label">Rank</div>
          <div className="value">{child.rank ?? '—'}</div>
        </div>
      </section>
      <section className="report-subjects">
        {subjects.map(([subject, result]) => (
          <div className="report-row" key={subject}>
            <span className="subject">{title(subject)}</span>
            <Score result={result} outOf={child.out_of} />
            {result.status === 'ok' && (
              <div className="bar" aria-hidden="true"><span style={{ width: `${(result.score / child.out_of) * 100}%` }} /></div>
            )}
          </div>
        ))}
      </section>
      {child.rank === null && <p className="muted">A rank is given once marks for all {subjects.length} subjects are in.</p>}
      <p className="muted">If a teacher corrects a mark, this page shows the new mark. Open the same link again to check.</p>
    </main>
  );
}
