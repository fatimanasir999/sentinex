'use client';
import { useApp } from '@/context/AppContext';
import { PPE, RANGE_NAME } from '@/lib/constants';
import { rel } from '@/lib/utils';
import PageHeader from '@/components/FilterBar';

const ST = { online: ['st-on', 'Online'], idle: ['st-idle', 'Idle'], offline: ['st-offline', 'Offline'] };

export default function CamerasPage() {
  const { data, view, range } = useApp();
  const counts = { online: 0, idle: 0, offline: 0 };
  data.cameras.forEach((c) => { counts[c.status]++; });
  return (
    <>
      <PageHeader title="Cameras" subtitle={`${data.cameras.length} registered · ${counts.online} online, ${counts.idle} idle, ${counts.offline} offline · violations in the ${RANGE_NAME[range]}`} showCamera={false} />
      <div className="camgrid">
        {data.cameras.map((c) => {
          const mine = data.incidents.filter((x) => x.camera === c.id && x.ts >= view.sp.start);
          const by = PPE.map((p) => ({ ...p, n: mine.filter((x) => x.ppe === p.k).length })).filter((p) => p.n).sort((a, b) => b.n - a.n);
          const last = mine.length ? mine[mine.length - 1].ts : null;
          const [cls, label] = ST[c.status] || ST.offline;
          return (
            <div className="card camc" key={c.id}>
              <div className="meta">
                <div><b>{c.name}</b><small>{c.id} · {c.zone}</small></div>
                <span className={`st ${cls}`}><i />{label}</span>
              </div>
              <div className="big"><b>{mine.length}</b><span>{mine.length === 1 ? 'violation' : 'violations'}</span></div>
              <div className="stack" title={by.map((p) => `${p.short}: ${p.n}`).join(' · ')}>
                {by.map((p) => <i key={p.k} style={{ flex: p.n, background: p.color }} />)}
              </div>
              <div className="foot">
                <span>Most missed: <b>{by[0] ? by[0].short : 'nothing'}</b></span>
                <span>{last ? <>Last: <b>{rel(data.now, last)}</b></> : 'No incidents'}</span>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
