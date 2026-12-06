'use client';
import { useMemo } from 'react';
import Link from 'next/link';
import { useApp } from '@/context/AppContext';
import { D, PPE, RANGE_NAME, USE_DEMO } from '@/lib/constants';
import { buckets, bucketLabels } from '@/lib/analytics';
import { fmt } from '@/lib/utils';
import PageHeader from '@/components/FilterBar';
import StatTile from '@/components/StatTile';
import AlertsCard from '@/components/AlertsCard';
import LineChart from '@/components/LineChart';
import RankedBars from '@/components/RankedBars';
import ModelStatusCard from '@/components/ModelStatusCard';
import Icon from '@/components/Icon';
import { Delta } from '@/components/Pill';

export default function DashboardPage() {
  const { data, user, view, range, camera, setIncidentFilter } = useApp();
  const hr = new Date().getHours();
  const hello = (hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening') + ', ' + (user?.name || 'Admin').split(' ')[0];
  const b = useMemo(() => buckets(data, view, camera), [data, view, camera]);
  const labels = useMemo(() => bucketLabels(range, view.sp, b.length), [range, view, b.length]);

  const tot = view.cur.length, prev = view.prev.length;
  const pct = prev ? Math.round(((tot - prev) / prev) * 100) : 0;
  const alerts24 = data.incidents.filter((x) => x.ts >= data.now - D && view.inCam(x)).length;
  const openHigh = view.cur.filter((x) => x.status === 'open' && x.severity === 'high').length;
  const online = data.cameras.filter((c) => c.status === 'online').length;
  const comp = view.checksCur ? (1 - tot / view.checksCur) * 100 : 100;
  const compPrev = view.checksPrev ? (1 - prev / view.checksPrev) * 100 : comp;
  const compDelta = +(comp - compPrev).toFixed(1);
  const resolvedN = view.cur.filter((x) => x.status === 'resolved').length;
  const resolved = tot ? (resolvedN / tot) * 100 : 0;
  const hotspots = data.cameras.map((c) => ({ label: c.name, n: view.cur.filter((x) => x.camera === c.id).length })).sort((a, c) => c.n - a.n).slice(0, 6);

  return (
    <>
      <PageHeader title={hello} subtitle={`Here is how PPE compliance looks over the ${RANGE_NAME[range]}`} demo={USE_DEMO} />

      {openHigh > 0 ? (
        <div className="attn">
          <Icon name="warn" />
          <span><b>{openHigh} high-severity {openHigh === 1 ? 'incident is' : 'incidents are'} still open</b> in the {RANGE_NAME[range]}. These are the ones to look at first.</span>
          <Link href="/incidents" className="btn" onClick={() => setIncidentFilter('open')}>Review them</Link>
        </div>
      ) : (
        <div className="attn calm"><Icon name="okc" /><span><b>Nothing urgent.</b> No high-severity incidents are waiting in the {RANGE_NAME[range]}.</span></div>
      )}

      <section className="grid g4">
        <StatTile label="Cameras online" value={online} foot={`of ${data.cameras.length} · ${data.cameras.filter((c) => c.status === 'idle').length} idle, ${data.cameras.filter((c) => c.status === 'offline').length} offline`} />
        <StatTile label="Incidents, last 24 hours" value={alerts24} foot={<>{openHigh} high severity open</>} spark={b.map((o) => o.v)} sparkColor="#c26a3d" />
        <StatTile label="Compliance" value={<>{comp.toFixed(1)}<small>%</small></>} foot={<><Delta value={compDelta} unit=" pts" /> vs the period before</>} />
        <StatTile label="Resolved" value={<>{Math.round(resolved)}<small>%</small></>} foot={`${fmt(resolvedN)} of ${fmt(tot)} incidents`} spark={b.map((o) => o.res)} sparkColor="#4e8a73" />
      </section>

      <section className="grid g-trend">
        <div className="card">
          <div className="ch">
            <div>
              <h3>Violations over time</h3>
              <div className="sub">{range === '24h' ? 'Per hour' : 'Per day'} · {fmt(tot)} in total <Delta value={pct} goodWhenDown /></div>
            </div>
            <div className="legend">
              <span><i className="sw" style={{ background: 'var(--s1)' }} />All</span>
              <span><i className="sw" style={{ background: 'var(--s2)' }} />High severity</span>
              <span><i className="sw" style={{ background: 'var(--s3)' }} />Resolved</span>
            </div>
          </div>
          <LineChart labels={labels} series={[
            { name: 'All', color: '#3f6aa5', vals: b.map((o) => o.v) },
            { name: 'High severity', color: '#c26a3d', vals: b.map((o) => o.high) },
            { name: 'Resolved', color: '#4e8a73', vals: b.map((o) => o.res) }
          ]} />
        </div>
        <div className="card">
          <div className="ch"><div><h3>What is missing</h3><div className="sub">Violations by type of gear</div></div></div>
          <RankedBars rows={PPE.map((p) => ({ label: p.label.replace('No ', ''), n: view.cur.filter((x) => x.ppe === p.k).length })).sort((a, c) => c.n - a.n)} />
        </div>
      </section>

      <section className="grid g3">
        <AlertsCard />
        <div className="card">
          <div className="ch"><div><h3>By camera</h3><div className="sub">Violations, {RANGE_NAME[range]}</div></div></div>
          <RankedBars rows={hotspots} />
        </div>
        <ModelStatusCard />
      </section>
    </>
  );
}
