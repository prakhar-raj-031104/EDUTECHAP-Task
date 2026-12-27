import { useCallback, useEffect, useState } from 'react';
import { api, title } from './api.js';
import EditScore from './EditScore.jsx';
import Icon from './Icon.jsx';
import Login from './Login.jsx';
import RegisterEntry from './RegisterEntry.jsx';
import ResultsTable from './ResultsTable.jsx';
import UploadBox from './UploadBox.jsx';

function ReviewList({ review, mayChange, onEdit, onDismiss }) {
  if (!review.length) return <p className="empty">Nothing needs review. Every row of the uploaded files was saved.</p>;
  return (
    <ul className="review">
      {review.map((item) => (
        <li key={item.id}>
          <div>
            <p className="review-who"><span className={`subject-tag ${item.subject}`}>{title(item.subject)}</span> {item.row_label}</p>
            <p className="review-why">{item.reason}</p>
            <p className="file-row"><span>{item.source === 'register photo' ? 'In the photo' : 'In the file'}</span> {item.raw.filter((cell) => cell !== null && cell !== '').join('  ·  ')}</p>
          </div>
          {mayChange(item.subject) && (
            <div className="row">
              {item.roll_no && <button className="primary" onClick={() => onEdit(item.roll_no, item.subject)}>Enter marks</button>}
              <button onClick={() => onDismiss(item)}>Dismiss</button>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function ChangeLog({ audit }) {
  if (!audit.length) return <p className="empty">No changes yet. Every upload and correction will be listed here.</p>;
  const when = (at) => new Date(at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  return (
    <div className="sheet"><table>
      <thead><tr><th>When</th><th>Who</th><th>How</th><th>Roll</th><th>Subject</th><th>Part</th><th>Change</th></tr></thead>
      <tbody>
        {audit.map((a) => (
          <tr key={a.id}>
            <td className="soft">{when(a.at)}</td><td className="name">{a.who}</td><td className="soft">{a.source}</td><td>{a.roll_no}</td>
            <td><span className={`subject-tag ${a.subject}`}>{title(a.subject)}</span></td><td className="soft">{a.component}</td>
            <td><span className="old">{a.old_value ?? 'empty'}</span> <span className="arrow" aria-label="changed to">→</span> <b>{a.new_value}</b></td>
          </tr>
        ))}
      </tbody>
    </table></div>
  );
}

// The frame of the staff screen, shown while the first data is on its way.
function Shell() {
  return (
    <div className="shell" aria-busy="true" aria-label="Loading">
      <aside className="side"><p className="brand"><span className="brand-mark" aria-hidden="true" />Test results</p></aside>
      <main className="main"><div className="ghost-box" style={{ width: 220, height: 40 }} /><div className="ghost-box tall" style={{ marginTop: 28 }} /></main>
    </div>
  );
}

export default function App() {
  const [session, setSession] = useState(undefined); // undefined: checking, null: logged out, else { user, subjects, out_of }
  const [data, setData] = useState(null); // { students, review, audit }
  const [tab, setTab] = useState('results');
  const [editing, setEditing] = useState(null); // { rollNo, subject }
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      // All four at once: the page is ready after one round trip, not two.
      const [me, students, review, audit] = await Promise.all([api('/me'), api('/results'), api('/review'), api('/audit')]);
      localStorage.setItem('staff', '1');
      setSession(me);
      setData({ students, review, audit });
      setError('');
    } catch (err) {
      if (err.status === 401) { localStorage.removeItem('staff'); setSession(null); }
      else setError(err.message);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  // Runs a change, then reloads. Any failure is shown at the top of the page.
  const change = (action) => action().then(load, (err) => setError(err.message));

  if (session === null) return <Login onLoggedIn={load} />;
  if (error && (!session || !data)) return <main className="loading"><p className="error" role="alert">{error} <button onClick={load}>Try again</button></p></main>;
  // Someone who was logged in last time sees the frame at once; anyone else sees the login page next.
  if (!session || !data) return localStorage.getItem('staff') ? <Shell /> : null;

  const { user, subjects, out_of: outOf } = session;
  const isOwner = user.role === 'owner';
  const mayChange = (subject) => isOwner || user.subject === subject;
  const edit = (rollNo, subject) => setEditing({ rollNo, subject });
  // Subjects with a single mark per student can be typed in from a paper register.
  const registers = Object.keys(subjects).filter((subject) => Object.keys(subjects[subject].parts).length === 1 && mayChange(subject));
  const uploadable = ['physics', 'chemistry'].filter(mayChange);
  const pages = {
    results: { icon: 'results', name: 'Results', about: 'Every student’s marks out of 40, total and rank. Click a mark to correct it.' },
    upload: { icon: 'upload', name: 'Upload marks', about: 'Upload the files as the teachers send them. Uploading a file again is safe.' },
    ...Object.fromEntries(registers.map((subject) => [subject, { icon: 'register', name: `${title(subject)} register`, about: 'Read the marks from a photo of the paper register, check them, and save them together.' }])),
    review: { icon: 'review', name: 'Needs review', about: 'Rows the app would not guess. Enter the right marks, or dismiss the row.' },
    audit: { icon: 'audit', name: 'Change log', about: 'Who changed which mark, and when. Nothing here can be edited or deleted.' },
  };

  return (
    <div className="shell">
      <aside className="side">
        <p className="brand"><span className="brand-mark" aria-hidden="true" />Test results</p>
        <nav aria-label="Sections">
          {Object.entries(pages).map(([key, page]) => (
            <button key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => setTab(key)}>
              <Icon name={page.icon} /><span>{page.name}</span>
              {key === 'review' && data.review.length > 0 && <span className="count">{data.review.length}</span>}
            </button>
          ))}
        </nav>
        <div className="me">
          <div><b>{user.name}</b><small>{isOwner ? 'All subjects' : `${title(user.subject)} teacher`}</small></div>
          <button aria-label="Log out" title="Log out" onClick={() => change(() => api('/logout', { method: 'POST' }))}><Icon name="logout" /></button>
        </div>
      </aside>

      <main className="main">
        <header className="page-head">
          <h1>{pages[tab].name}</h1>
          <p>{pages[tab].about}</p>
        </header>
        {error && <p className="error" role="alert">{error}</p>}

        {tab === 'results' && <ResultsTable students={data.students} subjects={Object.keys(subjects)} outOf={outOf} reviewCount={data.review.length} onOpenReview={() => setTab('review')} mayChange={mayChange} onEdit={edit} />}
        {tab === 'upload' && (
          <>
            <div className="uploads">
              {isOwner && <UploadBox label="Student list" hint="students.csv" kind="students" onSaved={load} />}
              {uploadable.map((subject) => <UploadBox key={subject} label={`${title(subject)} marks`} hint={subject === 'physics' ? 'Excel file' : 'CSV file'} kind={subject} onSaved={load} />)}
            </div>
            <p className="muted">Only marks that changed are updated, and marks entered by hand are never overwritten. Marks kept in a paper register are typed in on that subject’s register page.</p>
          </>
        )}
        {tab === 'review' && (
          <ReviewList review={data.review} mayChange={mayChange} onEdit={edit}
            onDismiss={(item) => change(() => api(`/review/${item.id}/dismiss`, { method: 'POST' }))} />
        )}
        {registers.includes(tab) && <RegisterEntry subject={tab} rules={subjects[tab]} students={data.students} onSaved={load} />}
        {tab === 'audit' && <ChangeLog audit={data.audit} />}

        {editing && (
          <EditScore
            student={data.students.find((s) => s.roll_no === editing.rollNo)} subject={editing.subject} rules={subjects[editing.subject]}
            onClose={() => setEditing(null)}
            onSaved={() => { setEditing(null); load(); }}
            onConflict={(message) => { setEditing(null); load().then(() => setError(message)); }}
          />
        )}
      </main>
    </div>
  );
}
