'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { api } from '@/lib/api';
import { PPE, USE_DEMO, ppeBy } from '@/lib/constants';
import { cap, downloadCsv } from '@/lib/utils';
import PageHeader from '@/components/FilterBar';
import Icon from '@/components/Icon';
import RankedBars from '@/components/RankedBars';

const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const mb = (n) => (n / 1048576).toFixed(1) + ' MB';
const SEV_RANK = { high: 3, medium: 2, low: 1 };

const PRESETS = [
  ['Standard', ['helmet', 'vest']],
  ['Hot work', ['helmet', 'goggles', 'gloves']],
  ['Full kit', PPE.map((p) => p.k)]
];

/* Only used in demo mode, so the page can be shown without the AI service. */
const SAMPLE = {
  people_tracked: 6, duration_s: 48,
  violations: [
    { track_id: 2, ppe: 'helmet', severity: 'high', confidence: 0.91, video_time_s: 6 },
    { track_id: 2, ppe: 'vest', severity: 'medium', confidence: 0.83, video_time_s: 6 },
    { track_id: 5, ppe: 'vest', severity: 'medium', confidence: 0.77, video_time_s: 21 },
    { track_id: 6, ppe: 'helmet', severity: 'high', confidence: 0.88, video_time_s: 33 }
  ]
};

export default function VideoPage() {
  const { token, data, reload } = useApp();
  const [file, setFile] = useState(null);
  const [url, setUrl] = useState('');
  const [over, setOver] = useState(false);
  const [cam, setCam] = useState(data.cameras[0]?.id || 'CAM-01');
  const [required, setRequired] = useState(['helmet', 'vest']);
  const [push, setPush] = useState(true);
  const [job, setJob] = useState(null);
  const [error, setError] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const timer = useRef(null);
  const videoRef = useRef(null);
  const resRef = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => { if (!file) { setUrl(''); return; } const u = URL.createObjectURL(file); setUrl(u); return () => URL.revokeObjectURL(u); }, [file]);

  const running = !!job && (job.status === 'queued' || job.status === 'running');
  useEffect(() => {
    if (!running) return;
    const t0 = Date.now(); setElapsed(0);
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - t0) / 1000)), 500);
    return () => clearInterval(id);
  }, [running]);

  const toggle = (k) => setRequired((r) => (r.includes(k) ? r.filter((x) => x !== k) : [...r, k]));

  function pick(f) {
    if (!f) return;
    if (!f.type.startsWith('video/') && !/\.(mp4|mov|avi|mkv|webm)$/i.test(f.name)) return setError('That does not look like a video file. Try an .mp4, .mov or .webm.');
    setError(''); setFile(f); setJob(null);
  }

  async function poll(id) {
    try {
      const j = await api.aiJob(token, id);
      setJob(j);
      if (j.status === 'queued' || j.status === 'running') timer.current = setTimeout(() => poll(id), 1000);
      else if (j.pushed?.created) reload();
    } catch (e) { setError(e.message); setJob(null); }
  }

  function startSample() {
    setJob({ status: 'running', progress: 0, file: file?.name });
    let p = 0;
    const id = setInterval(() => {
      p += 0.08;
      if (p >= 1) { clearInterval(id); setJob({ status: 'done', progress: 1, result: SAMPLE, sample: true }); }
      else setJob({ status: 'running', progress: p, file: file?.name });
    }, 280);
  }

  async function start(e) {
    e.preventDefault();
    if (!required.length) return setError('Pick at least one piece of gear to check for.');
    setError(''); setJob(null);
    if (USE_DEMO) return startSample();
    if (!file) return setError('Choose a video first.');
    const form = new FormData();
    form.append('file', file); form.append('camera_id', cam); form.append('required', required.join(',')); form.append('push', String(push));
    try {
      const { job_id } = await api.analyzeVideo(token, form);
      setJob({ status: 'queued', progress: 0 });
      poll(job_id);
    } catch (e2) { setError(e2.message); }
  }

  const r = job?.result;
  const people = useMemo(() => {
    if (!r) return [];
    const m = new Map();
    r.violations.forEach((v) => {
      const p = m.get(v.track_id) || { id: v.track_id, items: [], t: Infinity, sev: 'low', conf: [] };
      p.items.push(v); p.t = Math.min(p.t, v.video_time_s); p.conf.push(v.confidence);
      if (SEV_RANK[v.severity] > SEV_RANK[p.sev]) p.sev = v.severity;
      m.set(v.track_id, p);
    });
    return [...m.values()].sort((a, b) => SEV_RANK[b.sev] - SEV_RANK[a.sev] || a.t - b.t);
  }, [r]);
  const byGear = useMemo(() => (r ? PPE.map((p) => ({ label: p.short, n: r.violations.filter((v) => v.ppe === p.k).length })).filter((x) => x.n) : []), [r]);

  useEffect(() => { if (r && resRef.current && window.innerWidth < 1240) resRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [r]);

  function jump(t) {
    const v = videoRef.current; if (!v) return;
    v.currentTime = Math.max(0, t - 1); v.play().catch(() => {});
    v.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  const exportCsv = () => downloadCsv('sentinex-video-analysis.csv', [
    ['Person', 'Missing', 'Severity', 'Confidence %', 'Video time'],
    ...r.violations.map((v) => ['#' + v.track_id, ppeBy(v.ppe)?.label || v.ppe, v.severity, Math.round(v.confidence * 100), mmss(v.video_time_s)])
  ]);
  const reset = () => { setJob(null); setFile(null); setError(''); };

  const pct = Math.round((job?.progress || 0) * 100);
  const C = 2 * Math.PI * 51;
  const phase = !job ? -1 : job.status === 'queued' ? 0 : job.status === 'running' ? 1 : 3;

  return (
    <>
      <PageHeader title="Video analysis" subtitle="Drop in a recording and see who was missing required gear, and when." demo={USE_DEMO} showRange={false} showCamera={false} />
      <div className="vx">
        {/* ---------- left: set up ---------- */}
        <form className="vx-side" onSubmit={start}>
          <div className="card">
            <div className="ch"><h3><span className="stepno">1</span>Video</h3></div>
            {file ? (
              <div className="preview">
                <video ref={videoRef} src={url} controls preload="metadata" />
                <div className="pv-bar">
                  <Icon name="film" />
                  <div className="fi"><b>{file.name}</b><small>{mb(file.size)}</small></div>
                  <button type="button" className="btn" onClick={() => { setFile(null); setJob(null); }} disabled={running}>Change</button>
                </div>
              </div>
            ) : (
              <div className={`drop ${over ? 'over' : ''}`}
                onDragEnter={() => setOver(true)} onDragLeave={() => setOver(false)}
                onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files?.[0]); }} onDragOver={(e) => e.preventDefault()}>
                <span className="ic"><Icon name="upload" strokeWidth={1.8} /></span>
                <b>Drop a video here</b>
                <span>or click to browse · MP4, MOV, WebM</span>
                <input type="file" accept="video/*" aria-label="Video file" onChange={(e) => pick(e.target.files?.[0])} />
              </div>
            )}
          </div>

          <div className="card">
            <div className="ch"><h3><span className="stepno">2</span>Rules</h3></div>
            <div className="field">
              <label htmlFor="vc">Camera this came from</label>
              <select id="vc" className="select" value={cam} onChange={(e) => setCam(e.target.value)}>
                {data.cameras.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.id})</option>)}
              </select>
            </div>
            <fieldset className="field">
              <legend>Gear that must be worn</legend>
              <div className="presets">
                {PRESETS.map(([name, keys]) => <button type="button" key={name} onClick={() => setRequired(keys)}>{name}</button>)}
              </div>
              <div className="gear">
                {PPE.map((p) => (
                  <button type="button" key={p.k} className={required.includes(p.k) ? 'on' : ''} aria-pressed={required.includes(p.k)} onClick={() => toggle(p.k)}>
                    <i style={{ background: p.color }} />{p.short}<Icon name="tick" strokeWidth={2.4} />
                  </button>
                ))}
              </div>
            </fieldset>
            <label className="switch">
              <input type="checkbox" checked={push} onChange={(e) => setPush(e.target.checked)} />
              <span className="tr" />Add what it finds to the incident list
            </label>
            {error && <p className="form-err" role="alert">{error}</p>}
            <button className="btn brand big" type="submit" disabled={running}><Icon name="scan" strokeWidth={2} />{running ? 'Analysing…' : 'Analyse video'}</button>
          </div>
        </form>

        {/* ---------- right: result ---------- */}
        <div className="vx-main" ref={resRef}>
          {!job && (
            <div className="card idle">
              <span className="ic"><Icon name="vid" strokeWidth={1.7} /></span>
              <b>Results will show up here</b>
              <p>The detector watches the whole recording, follows each person through it and notes who is missing the gear you ticked.</p>
              <ol><li><b>1</b>Add a video</li><li><b>2</b>Pick the rules</li><li><b>3</b>Press Analyse</li></ol>
            </div>
          )}

          {running && (
            <div className="card">
              <div className="run">
                <div className="ringp">
                  <svg viewBox="0 0 120 120"><circle className="bg" cx="60" cy="60" r="51" /><circle className="fg" cx="60" cy="60" r="51" strokeDasharray={C} strokeDashoffset={C * (1 - (job.progress || 0))} /></svg>
                  <div className="pct"><b>{pct}%</b><small>{elapsed}s</small></div>
                </div>
                <div>
                  <h4>{job.status === 'queued' ? 'Waiting for a free slot…' : 'Looking through the footage…'}</h4>
                  <p>{job.file || file?.name || 'Your video'} is being checked frame by frame. Longer videos take longer; you can stay on this page.</p>
                  <div className="phases">
                    {['Queued', 'Detecting people and gear', 'Saving results'].map((t, i) => <span key={t} className={phase > i ? 'done' : phase === i ? 'now' : ''}>{t}</span>)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {job?.status === 'failed' && (
            <div className="verdict bad"><Icon name="warn" /><div><b>The analysis failed.</b> {job.error}</div></div>
          )}

          {r && (
            <>
              {job.sample && <div className="samplebar">Demo mode: this is a made-up sample result to show the layout. No video was analysed.</div>}
              <div className="sumrow">
                <div className="mini"><small>People checked</small><b>{r.people_tracked}</b></div>
                <div className={`mini ${people.length ? 'bad' : 'ok'}`}><small>With missing gear</small><b>{people.length}</b></div>
                <div className="mini"><small>Cases found</small><b>{r.violations.length}</b></div>
                <div className="mini"><small>Video length</small><b>{mmss(r.duration_s)}</b></div>
              </div>

              {people.length ? (
                <div className="verdict bad"><Icon name="warn" /><div><b>{people.length} of {r.people_tracked} {r.people_tracked === 1 ? 'person was' : 'people were'} missing required gear.</b> {url && !job.sample ? 'Press a time to jump to that moment in the video and check it yourself.' : 'The time shown is where each person was first flagged.'}</div></div>
              ) : (
                <div className="verdict ok"><Icon name="okc" /><div><b>Everyone had the required gear.</b> Nobody was flagged in this recording.</div></div>
              )}

              {!!people.length && (
                <div className="card">
                  <div className="ch"><div><h3>Who and when</h3><div className="sub">Most serious first</div></div>
                    <div className="resbar"><button className="btn" onClick={exportCsv}><Icon name="download" strokeWidth={2} />Download CSV</button><button className="btn" onClick={reset}>Analyse another</button></div>
                  </div>
                  <div className="people">
                    {people.map((p) => (
                      <div className={`person ${p.sev}`} key={p.id}>
                        <span className="n">#{p.id}</span>
                        <div>
                          <h5>Person #{p.id} · {cap(p.sev)} severity</h5>
                          <div className="miss">
                            {p.items.map((v) => <span className="pc miss" key={v.ppe}><i style={{ background: ppeBy(v.ppe)?.color }} />No {(ppeBy(v.ppe)?.short || v.ppe).toLowerCase()}</span>)}
                          </div>
                          <div className="conf">Sure about <b>{Math.round((p.conf.reduce((a, c) => a + c, 0) / p.conf.length) * 100)}%</b><span className="bar"><i style={{ width: `${Math.round((p.conf.reduce((a, c) => a + c, 0) / p.conf.length) * 100)}%` }} /></span></div>
                        </div>
                        {url && !job.sample
                          ? <button type="button" className="jump" onClick={() => jump(p.t)}><Icon name="play" strokeWidth={2} />{mmss(p.t)}</button>
                          : <span className="count">at {mmss(p.t)}</span>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {byGear.length > 1 && (
                <div className="card">
                  <div className="ch"><div><h3>What was missed</h3><div className="sub">Cases by type of gear</div></div></div>
                  <RankedBars rows={byGear} />
                </div>
              )}

              {job.push_error && <p className="form-err">Could not add these to the incident list: {job.push_error}</p>}
              {job.pushed && <p className="note">{job.pushed.created} added to the incident list.</p>}
              {!people.length && <div className="resbar"><button className="btn" onClick={reset}>Analyse another</button></div>}
              <p className="note">The detector can miss gear, for example a vest seen from behind. Check the footage before acting on a case.</p>
            </>
          )}
        </div>
      </div>
    </>
  );
}
