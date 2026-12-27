import { useState } from 'react';
import { api } from './api.js';

export default function Login({ onLoggedIn }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/login', { method: 'POST', json: { username, password } });
      onLoggedIn();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <section className="login-brand">
        <p className="brand"><span className="brand-mark" aria-hidden="true" />Test results</p>
        {/* A made-up result, to show what a parent receives. */}
        <div className="sample" aria-hidden="true">
          <div className="sample-sheet">
            <p className="sample-name">Sample student<small>Roll no. 100, Batch A</small></p>
            {[['Physics', 31], ['Chemistry', 28.8], ['Maths', 35]].map(([subject, score]) => (
              <div className="sample-row" key={subject}>
                <span>{subject}</span><b>{score}<small> / 40</small></b>
                <div className="bar"><span style={{ width: `${(score / 40) * 100}%` }} /></div>
              </div>
            ))}
          </div>
          <div className="sample-chip total"><small>Total</small><b>94.8</b></div>
          <div className="sample-chip rank"><small>Rank</small><b>4</b></div>
        </div>
        <div>
          <p className="login-line">Marks in, checked, and out to parents the same evening.</p>
          <ul className="login-points">
            <li>Totals are added up again, never copied</li>
            <li>Absent is shown as absent, not zero</li>
            <li>Every correction is recorded with who made it</li>
          </ul>
        </div>
      </section>
      <section className="login-form">
        <h1>Staff login</h1>
        <form onSubmit={submit} className="stack">
          <label>Username <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoFocus required /></label>
          <label>Password <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required /></label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="primary" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
        </form>
        <p className="muted">Parents do not log in. Please open the link the institute sent you.</p>
      </section>
    </main>
  );
}
