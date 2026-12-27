import { useState } from 'react';
import { title } from './api.js';
import Icon from './Icon.jsx';

// One mark in the table. For someone who may change it, the whole cell is the edit button.
function MarkCell({ result, outOf, label, onEdit }) {
  const content = result.status === 'absent' ? <span className="tag absent">Absent</span>
    : result.status === 'pending' ? <span className="blank">{onEdit ? 'Add' : '—'}</span>
    : <><b>{result.score}</b><span className="meter" aria-hidden="true"><i style={{ width: `${(result.score / outOf) * 100}%` }} /></span></>;
  const says = result.status === 'ok' ? `${result.score} out of ${outOf}` : result.status === 'absent' ? 'absent' : 'not received';
  if (!onEdit) return <span className="cell" title={says}>{content}</span>;
  return <button className="cell" aria-label={`${label}: ${says}. Edit`} title="Click to edit" onClick={onEdit}>{content}</button>;
}

function ParentLink({ student }) {
  const [copied, setCopied] = useState(false);
  const url = `${window.location.origin}/r/${student.token}`;
  async function copy() {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }
  return (
    <span className="link-actions">
      <button className="ghost" onClick={copy} aria-label={`Copy the parent link of ${student.name}`}><Icon name={copied ? 'check' : 'copy'} />{copied ? 'Copied' : 'Copy link'}</button>
      <a className="ghost" href={url} target="_blank" rel="noreferrer" aria-label={`Open the parent page of ${student.name}`} title="Open the parent page"><Icon name="open" /></a>
    </span>
  );
}

export default function ResultsTable({ students, subjects, outOf, reviewCount, onOpenReview, mayChange, onEdit }) {
  const [search, setSearch] = useState('');
  const [batch, setBatch] = useState('All');
  if (!students.length) return <p className="empty">No students yet. The owner uploads the student list in “Upload marks”.</p>;

  const batches = ['All', ...new Set(students.map((s) => s.batch))];
  const wanted = search.trim().toLowerCase();
  const shown = students.filter((s) => (batch === 'All' || s.batch === batch) && (!wanted || s.name.toLowerCase().includes(wanted) || String(s.roll_no).includes(wanted)));
  const papers = students.flatMap((s) => Object.values(s.subjects));
  const complete = students.filter((s) => Object.values(s.subjects).every((p) => p.status !== 'pending')).length;
  const waiting = papers.filter((p) => p.status === 'pending').length;
  const absent = papers.filter((p) => p.status === 'absent').length;

  return (
    <>
      <section className="status" aria-label="Where the results stand">
        <div className="status-main">
          <p className="status-number">{complete}<small> of {students.length}</small></p>
          <p>students have every mark in</p>
          <div className="status-bar" aria-hidden="true"><i style={{ width: `${(complete / students.length) * 100}%` }} /></div>
        </div>
        <div className="status-item"><b>{waiting}</b><span>marks not received yet</span></div>
        <div className="status-item"><b>{absent}</b><span>papers marked absent</span></div>
        <button className={reviewCount ? 'status-item alert' : 'status-item'} onClick={onOpenReview}>
          <b>{reviewCount}</b><span>{reviewCount === 1 ? 'row needs' : 'rows need'} your decision</span>
        </button>
      </section>
      <div className="toolbar">
        <label className="search"><Icon name="search" /><input type="search" placeholder="Search by name or roll number" aria-label="Search by name or roll number" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
        <div className="segmented" role="group" aria-label="Batch">
          {batches.map((b) => <button key={b} aria-pressed={batch === b} onClick={() => setBatch(b)}>{b === 'All' ? 'All batches' : `Batch ${b}`}</button>)}
        </div>
      </div>
      <div className="sheet"><table className="results">
        <thead><tr><th>Roll</th><th>Student</th>{subjects.map((s) => <th key={s}>{title(s)} <small>/ {outOf}</small></th>)}<th className="num">Total <small>/ {subjects.length * outOf}</small></th><th className="num">Rank</th><th>For the parent</th></tr></thead>
        <tbody>
          {shown.map((student) => (
            <tr key={student.roll_no}>
              <td className="soft">{student.roll_no}</td>
              <td className="name">{student.name}<small>Batch {student.batch}</small></td>
              {subjects.map((subject) => (
                <td key={subject}>
                  <MarkCell result={student.subjects[subject]} outOf={outOf} label={`${title(subject)} marks of ${student.name}`}
                    onEdit={mayChange(subject) ? () => onEdit(student.roll_no, subject) : null} />
                </td>
              ))}
              <td className="num total">{student.total ?? '—'}</td>
              <td className="num">{student.rank === null ? <span className="soft">—</span> : <span className={student.rank <= 3 ? 'rank top' : 'rank'}>{student.rank}</span>}</td>
              <td><ParentLink student={student} /></td>
            </tr>
          ))}
        </tbody>
      </table></div>
      {!shown.length && <p className="empty">No student matches “{search}”{batch !== 'All' && ` in batch ${batch}`}.</p>}
    </>
  );
}
