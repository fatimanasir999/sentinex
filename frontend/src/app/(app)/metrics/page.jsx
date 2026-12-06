'use client';
import { useMemo } from 'react';
import { useApp } from '@/context/AppContext';
import { PPE, RANGE_NAME } from '@/lib/constants';
import { buckets, bucketLabels, heatGrid } from '@/lib/analytics';
import { fmt } from '@/lib/utils';
import PageHeader from '@/components/FilterBar';
import StatTile from '@/components/StatTile';
import LineChart from '@/components/LineChart';
import RankedBars from '@/components/RankedBars';

export default function MetricsPage() {
  const { data, view, range, camera } = useApp();
  const b = useMemo(() => buckets(data, view, camera), [data, view, camera]);
  const labels = useMemo(() => bucketLabels(range, view.sp, b.length), [range, view, b.length]);

  const tot = view.cur.length;
  const count = (k) => view.cur.filter((x) => x.status === k).length;
  const comp = view.checksCur ? (1 - tot / view.checksCur) * 100 : 100;

  const byType = PPE.map((p) => ({ label: p.label.replace('No ', ''), n: view.cur.filter((x) => x.ppe === p.k).length })).sort((a, c) => c.n - a.n);
  const zoneCount = {};
  view.cur.forEach((x) => { const z = data.cameras.find((c) => c.id === x.camera).zone; zoneCount[z] = (zoneCount[z] || 0) + 1; });
  const byZone = Object.entries(zoneCount).map(([label, n]) => ({ label, n })).sort((a, c) => c.n - a.n).slice(0, 6);

  // which weekday and which hour of the day see the most violations
  const grid = heatGrid(view.cur);
  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const byDay = grid.map((row, i) => ({ label: DAYS[i], n: row.reduce((a, c) => a + c, 0) }));
  const hourTot = Array.from({ length: 24 }, (_, h) => grid.reduce((a, row) => a + row[h], 0));
  const busy = hourTot.indexOf(Math.max(...hourTot));
  const hh = (h) => String(h).padStart(2, '0') + ':00';

  // compliance per day/hour, carrying the last value over when there were no checks
  let last = 100;
  const rate = b.map((o) => { if (o.c > 0) last = (1 - o.v / o.c) * 100; return +last.toFixed(2); });
  const lo = Math.floor(Math.min(...rate) - 1), hi = Math.min(100, Math.ceil(Math.max(...rate) + 0.5));

  return (
    <>
      <PageHeader title="Metrics" subtitle={`How things went in the ${RANGE_NAME[range]}`} />

      <p className="summary">
        {tot === 0
          ? <>No missing gear was found in the {RANGE_NAME[range]}.</>
          : <>In the {RANGE_NAME[range]}, <b>{fmt(view.checksCur)}</b> checks were run and <b>{fmt(tot)}</b> of them found someone missing gear.
              {' '}<b>{byType[0].label.toLowerCase()}</b> was missed most often ({fmt(byType[0].n)} times)
              {byZone[0] && <>, and the most cases came from the <b>{byZone[0].label.toLowerCase()}</b> area ({fmt(byZone[0].n)})</>}.</>}
      </p>

      <section className="grid g4">
        <StatTile label="Compliance" value={<>{comp.toFixed(1)}<small>%</small></>} foot="checks with nothing missing" />
        <StatTile label="Open" value={count('open')} foot="nobody has looked yet" />
        <StatTile label="Reviewed" value={count('reviewed')} foot="seen, not closed" />
        <StatTile label="Resolved" value={count('resolved')} foot="closed" />
      </section>

      <section className="grid g-met2">
        <div className="card">
          <div className="ch"><div><h3>Compliance over time</h3><div className="sub">Share of checks with nothing missing</div></div></div>
          <LineChart labels={labels} h={250} ml={46} min={lo} max={Math.max(hi, lo + 2)} yf={(x) => Math.round(x * 10) / 10 + '%'}
            series={[{ name: 'Compliance', color: '#3f6aa5', vals: rate }]} />
        </div>
        <div className="card">
          <div className="ch"><div><h3>What gets missed</h3><div className="sub">Violations by type of gear</div></div></div>
          <RankedBars rows={byType} />
        </div>
      </section>

      <section className="grid g-met">
        <div className="card">
          <div className="ch"><div><h3>Where</h3><div className="sub">Violations by area</div></div></div>
          <RankedBars rows={byZone} />
        </div>
        <div className="card">
          <div className="ch"><div><h3>When</h3><div className="sub">Violations by day of the week</div></div></div>
          <RankedBars rows={byDay} />
          {tot > 0 && <p className="note">The busiest hour is <b>{hh(busy)}</b> to <b>{hh((busy + 1) % 24)}</b> ({fmt(hourTot[busy])} cases).</p>}
        </div>
      </section>
    </>
  );
}
