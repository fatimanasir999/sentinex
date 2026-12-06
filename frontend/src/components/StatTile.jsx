/* One number with a label. Optional: delta badge (in `foot`), a tiny trend line (`spark`), a status dot (`led`). */
function Spark({ vals, color = '#3f6aa5' }) {
  if (!vals || vals.length < 2) return null;
  const max = Math.max(1, ...vals), W = 92, H = 34, p = 3;
  const pts = vals.map((v, i) => [p + (i / (vals.length - 1)) * (W - 2 * p), H - p - (v / max) * (H - 2 * p)]);
  return (
    <svg className="spark" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <path d={pts.map((q, i) => `${i ? 'L' : 'M'}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(' ')} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function StatTile({ label, value, foot, led, spark, sparkColor }) {
  return (
    <div className="card stat">
      {led && <span className={`led ${led === 'ok' ? 'ok' : ''}`} />}
      <div className="l">{label}</div>
      <div className="v">{value}</div>
      <div className="f">{foot}</div>
      <Spark vals={spark} color={sparkColor} />
    </div>
  );
}
