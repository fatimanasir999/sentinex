'use client';
import { useMemo, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { INCIDENT_FILTERS, ppeBy } from '@/lib/constants';
import { cap, clockStr, downloadCsv, fmt, rel } from '@/lib/utils';
import { SeverityPill, StatusPill } from './Pill';
import SearchBar from './SearchBar';
import Icon from './Icon';

const SEVERITIES = ['all', 'high', 'medium', 'low'];

export default function IncidentTable({ incidents }) {
  const { data, incidentFilter, setIncidentFilter, setDrawerId, search, setSearch } = useApp();
  const [rows, setRows] = useState(10);
  const [sev, setSev] = useState('all');
  const camBy = (id) => data.cameras.find((c) => c.id === id);

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return incidents.slice().reverse().filter((x) => {
      if (incidentFilter !== 'all' && x.status !== incidentFilter) return false;
      if (sev !== 'all' && x.severity !== sev) return false;
      if (!q) return true;
      const c = data.cameras.find((k) => k.id === x.camera);
      return [x.id, x.camera, c?.name, c?.zone, ppeBy(x.ppe)?.label, x.severity, x.status].join(' ').toLowerCase().includes(q);
    });
  }, [incidents, incidentFilter, sev, search, data.cameras]);
  const shown = list.slice(0, rows);

  const exportCsv = () => downloadCsv('sentinex-incidents.csv', [
    ['Incident', 'Time', 'Violation', 'Camera', 'Zone', 'Severity', 'Confidence %', 'Status'],
    ...list.map((x) => { const c = camBy(x.camera); return [x.id, new Date(x.ts).toISOString(), ppeBy(x.ppe).label, c.name, c.zone, x.severity, Math.round(x.conf * 100), x.status]; })
  ]);

  return (
    <>
      <div className="listtools">
        <SearchBar placeholder="Search by ID, camera, zone or violation" />
        <button className="btn" onClick={exportCsv} disabled={!list.length}><Icon name="download" strokeWidth={2} />Export CSV</button>
      </div>
      <div className="card">
        <div className="ch">
          <div><h3>Incident log</h3><div className="sub">Newest first · click a row for details</div></div>
          <div className="tbl-tools">
            <div className="chips" role="group" aria-label="Status">
              {INCIDENT_FILTERS.map((k) => (
                <button key={k} className={incidentFilter === k ? 'on' : ''} onClick={() => { setIncidentFilter(k); setRows(10); }}>{cap(k)}</button>
              ))}
            </div>
            <div className="chips" role="group" aria-label="Severity">
              {SEVERITIES.map((k) => (
                <button key={k} className={sev === k ? 'on' : ''} onClick={() => { setSev(k); setRows(10); }}>{k === 'all' ? 'Any severity' : cap(k)}</button>
              ))}
            </div>
          </div>
        </div>
        <div className="tw">
          <table>
            <thead><tr><th>Incident</th><th>Violation</th><th>Camera / zone</th><th>Severity</th><th>Confidence</th><th>Status</th></tr></thead>
            <tbody>
              {shown.length ? shown.map((x) => {
                const p = ppeBy(x.ppe), c = camBy(x.camera);
                return (
                  <tr key={x.id} onClick={() => setDrawerId(x.id)}>
                    <td><span className="id">{x.id}</span><span className="sub2">{rel(data.now, x.ts)} · {clockStr(x.ts)}</span></td>
                    <td><span className="viol"><i style={{ background: p.color }} />{p.label}</span></td>
                    <td>{c.name}<span className="sub2">{c.id} · {c.zone}</span></td>
                    <td><SeverityPill severity={x.severity} /></td>
                    <td style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--text2)' }}>{Math.round(x.conf * 100)}%</td>
                    <td><StatusPill status={x.status} /></td>
                  </tr>
                );
              }) : <tr><td colSpan={6}><div className="empty">No incidents match these filters.{search && <> <button className="showmore" onClick={() => setSearch('')}>Clear the search</button></>}</div></td></tr>}
            </tbody>
          </table>
        </div>
        <div className="more">
          <span>Showing {Math.min(rows, list.length)} of {fmt(list.length)}</span>
          {list.length > rows && <button className="btn" onClick={() => setRows(rows + 10)}>Show more</button>}
        </div>
      </div>
    </>
  );
}
