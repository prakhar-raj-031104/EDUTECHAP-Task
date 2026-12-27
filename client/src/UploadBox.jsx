import { useState } from 'react';
import { uploadFile } from './api.js';

// One file input. Uploads as soon as a file is chosen and shows what the server did with it.
export default function UploadBox({ label, hint, kind, onSaved }) {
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
      setSummary(await uploadFile(kind, file));
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      input.value = ''; // so the same file can be chosen again
    }
  }

  return (
    <div className="upload">
      <h2>{label}</h2>
      <p className="muted">{hint}</p>
      <label className="file-button">{busy ? 'Uploading…' : 'Choose file'}<input type="file" onChange={send} disabled={busy} /></label>
      {error && <p className="error" role="alert">{error}</p>}
      {summary && (
        <div className="upload-result" role="status">
          {'students' in summary
            ? <p>{summary.students} students saved.</p>
            : <p>Students: {summary.added} added, {summary.changed} changed, {summary.unchanged} unchanged
                {summary.kept_by_hand > 0 && `, ${summary.kept_by_hand} kept as entered by hand`}. {summary.needs_review} need review.</p>}
          <ul>{summary.warnings?.map((warning) => <li key={warning}>{warning}</li>)}</ul>
        </div>
      )}
    </div>
  );
}
