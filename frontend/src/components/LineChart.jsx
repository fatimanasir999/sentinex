'use client';
import { useRef, useState } from 'react';
import { useWidth } from '@/hooks/useWidth';
import { useTooltip, TipBody } from './Tooltip';

/* Straight line through the points. */
const line = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');

/*
  labels: [{ short, long }]  one per point
  series: [{ name, color, vals }]
  min/max: fixed y range (otherwise 0..auto);  yf: y value formatter
*/
export default function LineChart({ labels, series, h = 270, ml = 34, min, max, yf }) {
  const [ref, W] = useWidth();
  const tip = useTooltip();
  const svgRef = useRef(null);
  const [hover, setHover] = useState(null);

  if (!W) return <div className="chart" ref={ref} style={{ height: h }} />;

  const m = { l: ml, r: 12, t: 12, b: 26 }, n = series[0].vals.length;
  const all = series.flatMap((s) => s.vals);
  const lo = min ?? 0;
  let hi = max ?? Math.max(4, ...all), step;
  if (min === undefined) {
    step = hi <= 8 ? 2 : hi <= 20 ? 5 : hi <= 50 ? 10 : hi <= 100 ? 20 : 50;
    hi = Math.ceil(hi / step) * step;
  } else step = (hi - lo) / 4;
  const iw = W - m.l - m.r, ih = h - m.t - m.b;
  const x = (i) => m.l + (n === 1 ? iw / 2 : (i / (n - 1)) * iw);
  const y = (v) => m.t + ih - ((v - lo) / (hi - lo)) * ih;
  const fy = yf || ((v) => Math.round(v));

  const ticks = [];
  for (let t = lo; t <= hi + 1e-9; t += step) ticks.push(t);
  const every = Math.ceil(n / Math.max(2, Math.floor(iw / 64)));

  const onMove = (e) => {
    const r = svgRef.current.getBoundingClientRect();
    const i = Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left - m.l) / (iw || 1)) * (n - 1))));
    setHover(i);
    tip.show(e, <TipBody title={labels[i].long} rows={series.map((s) => ({ color: s.color, label: s.name, value: fy(s.vals[i]) }))} />);
  };
  const onLeave = () => { setHover(null); tip.hide(); };

  return (
    <div className="chart" ref={ref}>
      <svg ref={svgRef} viewBox={`0 0 ${W} ${h}`} height={h}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} stroke={t === lo ? '#d9dde4' : '#eceef2'} />
            <text x={m.l - 8} y={y(t) + 4} textAnchor="end">{fy(t)}</text>
          </g>
        ))}
        {labels.map((l, i) => i % every === 0 && <text key={i} x={x(i)} y={h - 6} textAnchor="middle">{l.short}</text>)}
        {series.map((s) => {
          const d = line(s.vals.map((v, i) => [x(i), y(v)]));
          return (
            <g key={s.name}>
              <path d={d} fill="none" stroke={s.color} strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />
            </g>
          );
        })}
        {hover !== null && (
          <>
            <line x1={x(hover)} x2={x(hover)} y1={m.t} y2={m.t + ih} stroke="#aab2c0" strokeDasharray="3 3" />
            {series.map((s) => <circle key={s.name} cx={x(hover)} cy={y(s.vals[hover])} r="5" fill={s.color} stroke="#fff" strokeWidth="2" />)}
          </>
        )}
        <rect x={m.l} y="0" width={iw} height={h} fill="transparent" onMouseMove={onMove} onMouseLeave={onLeave} />
      </svg>
    </div>
  );
}
