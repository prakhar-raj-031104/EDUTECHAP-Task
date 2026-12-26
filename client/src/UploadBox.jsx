import { useState } from 'react';
import { uploadFile } from './api.js';

// One file input. Uploads as soon as a file is chosen and shows what the server did with it.
export default function UploadBox({ label, kind, who, onSaved }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState(null);

  async function send(event) {
    const input = event.target;
    const file = input.files[0];
    if (!file) return;
    setBusy(true);
    setError('');
    setSummary(null);
    try {
      setSummary(await uploadFile(kind, file, who));
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      input.value = ''; // so the same file can be chosen again
    }
  }

  return (
    <div className="card">
      <label><b>{label}</b><br /><input type="file" onChange={send} disabled={busy} /></label>
      {busy && <p className="muted">Uploading…</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {summary && (
        <div className="muted">
          {'students' in summary
            ? <p>{summary.students} students saved.</p>
            : <p>{summary.added} added, {summary.changed} changed, {summary.unchanged} unchanged, {summary.absent} absent, {summary.needs_review} need review.</p>}
          <ul>{summary.warnings?.map((warning) => <li key={warning}>{warning}</li>)}</ul>
        </div>
      )}
    </div>
  );
}
