'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { USE_DEMO } from '@/lib/constants';

/* Asks the FastAPI service how the detector is doing. Real values only; nothing is simulated. */
export default function ModelStatusCard() {
  const [h, setH] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => {
    if (USE_DEMO) { setErr('Demo mode: the AI service is not used.'); return; }
    api.aiHealth().then(setH).catch((e) => setErr(e.message));
  }, []);
  const rows = h && [
    ['Status', h.ok ? 'Ready' : 'Not loaded'],
    ['Model', h.model],
    ['Runs on', h.provider?.replace('ExecutionProvider', '')],
    ['Input size', `${h.input_size} px`],
    ['Classes', h.classes]
  ];
  return (
    <div className="card">
      <div className="ch"><div><h3>Detector</h3><div className="sub">From the AI service</div></div></div>
      {rows && <dl className="kv">{rows.map(([k, v]) => <div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
      {!h && !err && <div className="empty">Checking…</div>}
      {err && <div className="empty" style={{ fontSize: 13 }}>{err}</div>}
    </div>
  );
}
