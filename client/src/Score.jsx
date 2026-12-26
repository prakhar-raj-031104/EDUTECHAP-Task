// One subject cell: a mark out of 40, "Absent", or "Not entered yet". Never a zero for absent.
export default function Score({ s }) {
  if (s.status === 'absent') return <span className="tag absent">Absent</span>;
  if (s.status === 'pending') return <span className="tag pending">Not entered yet</span>;
  return <span>{s.score} / 40</span>;
}
