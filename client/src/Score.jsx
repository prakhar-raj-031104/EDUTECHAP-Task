// One subject's cell: a mark, "Absent" or "Not entered yet". Absent is never shown as zero.
export default function Score({ result, outOf }) {
  if (result.status === 'absent') return <span className="tag absent">Absent</span>;
  if (result.status === 'pending') return <span className="tag pending">Not entered yet</span>;
  return <span>{result.score} / {outOf}</span>;
}
