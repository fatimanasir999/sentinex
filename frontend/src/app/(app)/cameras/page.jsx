'use client';
import { useState } from 'react';
import { useApp } from '@/context/AppContext';
import { PPE, RANGE_NAME } from '@/lib/constants';
import { rel } from '@/lib/utils';
import PageHeader from '@/components/FilterBar';

const ST = { online: ['st-on', 'Online'], idle: ['st-idle', 'Idle'], offline: ['st-offline', 'Offline'] };
const EMPTY = { id: null, name: '', zone: '', status: 'online', required: ['helmet', 'vest'] };

export default function CamerasPage() {
  const { data, view, range, user, saveCamera, removeCamera } = useApp();
  const isAdmin = user?.role === 'ADMIN';
  const [form, setForm] = useState(null);      // null = closed, otherwise the camera being added / edited
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(null);  // camera id waiting for "Sure? Delete"

  const counts = { online: 0, idle: 0, offline: 0 };
  data.cameras.forEach((c) => { counts[c.status]++; });

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const toggle = (k) => setForm((f) => ({ ...f, required: f.required.includes(k) ? f.required.filter((x) => x !== k) : [...f.required, k] }));
  const open = (c) => { setError(''); setForm(c ? { id: c.id, name: c.name, zone: c.zone, status: c.status, required: c.required || ['helmet', 'vest'] } : EMPTY); };

  async function save(e) {
    e.preventDefault();
    if (!form.required.length) return setError('Pick at least one piece of gear.');
    setError(''); setBusy(true);
    const body = { name: form.name, zone: form.zone, status: form.status, required: form.required };
    try {
      await saveCamera(form.id, body);
      setForm(null);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function remove(c) {
    setError('');
    try { await removeCamera(c.id); setAsking(null); }
    catch (err) { setAsking(null); setError(err.message); }
  }

  return (
    <>
      <PageHeader title="Cameras" subtitle={`${data.cameras.length} registered · ${counts.online} online, ${counts.idle} idle, ${counts.offline} offline · violations in the ${RANGE_NAME[range]}`} showCamera={false}>
        {isAdmin && <button className="btn primary" onClick={() => open(null)}>Add camera</button>}
      </PageHeader>
      {!isAdmin && <p className="note">Only admins can add, edit or delete cameras. You are signed in as {user?.role?.toLowerCase()}.</p>}
      {error && !form && <p className="form-err" role="alert">{error}</p>}

      {form && (
        <form className="card camform" onSubmit={save}>
          <div className="ch"><h3>{form.id ? `Edit ${form.id}` : 'Add a camera'}</h3></div>
          <div className="camform-grid">
            <div className="field"><label htmlFor="cn">Camera name</label><input id="cn" type="text" value={form.name} onChange={set('name')} placeholder="e.g. Furnace Section" required /></div>
            <div className="field"><label htmlFor="cz">Zone</label><input id="cz" type="text" value={form.zone} onChange={set('zone')} placeholder="e.g. Hot work" required /></div>
            <div className="field">
              <label htmlFor="cs">Status</label>
              <select id="cs" className="select" value={form.status} onChange={set('status')}>
                <option value="online">Online</option><option value="idle">Idle</option><option value="offline">Offline</option>
              </select>
            </div>
          </div>
          <fieldset className="field">
            <legend>Gear every person on this camera must wear</legend>
            <div className="gear">
              {PPE.map((p) => (
                <button type="button" key={p.k} className={form.required.includes(p.k) ? 'on' : ''} aria-pressed={form.required.includes(p.k)} onClick={() => toggle(p.k)}>
                  <i style={{ background: p.color }} />{p.short}
                </button>
              ))}
            </div>
          </fieldset>
          {error && <p className="form-err" role="alert">{error}</p>}
          <div className="formbtns">
            <button className="btn primary" type="submit" disabled={busy}>{busy ? 'Saving…' : form.id ? 'Save changes' : 'Add camera'}</button>
            <button className="btn" type="button" onClick={() => { setForm(null); setError(''); }}>Cancel</button>
          </div>
          <p className="note">The video analysis page uses this gear list automatically when you pick this camera.</p>
        </form>
      )}

      <div className="camgrid">
        {data.cameras.map((c) => {
          const mine = data.incidents.filter((x) => x.camera === c.id && x.ts >= view.sp.start);
          const by = PPE.map((p) => ({ ...p, n: mine.filter((x) => x.ppe === p.k).length })).filter((p) => p.n).sort((a, b) => b.n - a.n);
          const last = mine.length ? mine[mine.length - 1].ts : null;
          const [cls, label] = ST[c.status] || ST.offline;
          const req = (c.required || []).map((k) => PPE.find((p) => p.k === k)?.short).filter(Boolean);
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
              {req.length > 0 && <div className="reqline">Must wear: <b>{req.join(', ')}</b></div>}
              {isAdmin && (
                <div className="row-actions camact">
                  <button className="btn" onClick={() => open(c)}>Edit</button>
                  {asking === c.id
                    ? <><button className="btn danger" onClick={() => remove(c)}>Sure? Delete camera and its incidents</button><button className="btn" onClick={() => setAsking(null)}>Keep</button></>
                    : <button className="btn danger" onClick={() => setAsking(c.id)}>Delete</button>}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
