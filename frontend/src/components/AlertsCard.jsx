'use client';
import Link from 'next/link';
import { useApp } from '@/context/AppContext';
import { ppeBy } from '@/lib/constants';
import { hhmm } from '@/lib/utils';

const DOT = { high: 'var(--crit)', medium: 'var(--warn)', low: 'var(--low)' };

/* The latest incidents that are not resolved yet. */
export default function AlertsCard() {
  const { data, view, setDrawerId } = useApp();
  const items = view.cur.slice(-40).reverse().filter((x) => x.status !== 'resolved').slice(0, 6);
  const camName = (id) => data.cameras.find((c) => c.id === id)?.name;
  return (
    <div className="card">
      <div className="ch"><div><h3>Latest open incidents</h3><div className="sub">Not resolved yet</div></div></div>
      <ul className="alerts">
        {items.map((x) => (
          <li key={x.id} onClick={() => setDrawerId(x.id)}>
            <i style={{ background: DOT[x.severity] }} title={x.severity} />
            <span><b>{ppeBy(x.ppe).label}</b>{camName(x.camera)}</span>
            <time>{hhmm(x.ts)}</time>
          </li>
        ))}
        {!items.length && <li className="empty">Nothing open.</li>}
      </ul>
      <Link href="/incidents" className="showmore">See all incidents</Link>
    </div>
  );
}
