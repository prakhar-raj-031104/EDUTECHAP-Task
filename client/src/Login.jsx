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
        <p className="login-line">Marks in, checked, and out to parents the same evening.</p>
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
