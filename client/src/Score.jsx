// One subject's mark: a number, "Absent" or "Not entered yet". Absent is never shown as zero.
export default function Score({ result, outOf }) {
  if (result.status === 'absent') return <span className="tag absent">Absent</span>;
  if (result.status === 'pending') return <span className="tag pending">Not entered yet</span>;
  return <span className="mark"><b>{result.score}</b> <small>/ {outOf}</small></span>;
}
