'use client';
import { useCallback, useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { api } from '@/lib/api';
import { USE_DEMO } from '@/lib/constants';
import PageHeader from '@/components/FilterBar';

const ROLES = [['ADMIN', 'Admin'], ['SUPERVISOR', 'Supervisor'], ['VIEWER', 'Viewer']];
const roleName = (r) => ROLES.find((x) => x[0] === r)?.[1] || r;
const EMPTY = { id: null, name: '', email: '', password: '', role: 'VIEWER', cardId: '' };

export default function UsersPage() {
  const { token, user } = useApp();
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isAdmin = user?.role === 'ADMIN';

  const load = useCallback(async () => {
    try { setUsers(await api.users(token)); } catch (e) { setError(e.message); }
  }, [token]);
  useEffect(() => { if (isAdmin && !USE_DEMO) load(); }, [isAdmin, load]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function save(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    const body = { name: form.name, email: form.email, role: form.role, cardId: form.cardId };
    try {
      if (form.id) {
        if (form.password) body.password = form.password;   // left empty = keep the old password
        await api.updateUser(token, form.id, body);
      } else {
        await api.createUser(token, { ...body, password: form.password });
      }
      setForm(EMPTY);
      await load();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function remove(u) {
    if (!window.confirm(`Delete ${u.name}? This cannot be undone.`)) return;
    setError('');
    try { await api.deleteUser(token, u.id); await load(); }
    catch (err) { setError(err.message); }
  }

  const edit = (u) => { setError(''); setForm({ id: u.id, name: u.name, email: u.email, password: '', role: u.role, cardId: u.cardId || '' }); };

  if (USE_DEMO) return <div className="card"><div className="empty">User management needs the backend, so it is switched off in demo mode.</div></div>;
  if (!isAdmin) return <div className="card"><div className="empty">Only admins can manage users.</div></div>;

  return (
    <>
      <PageHeader title="Users" subtitle="Who can sign in, and what they can do." showRange={false} showCamera={false} />
      <div className="grid g-met2">
        <div className="card">
          <div className="ch"><h3>Accounts</h3></div>
          <div className="tw">
            <table>
              <thead><tr><th>Name</th><th>Role</th><th>Card ID</th><th /></tr></thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} style={{ cursor: 'default' }}>
                    <td>{u.name}<span className="sub2">{u.email}</span></td>
                    <td>{roleName(u.role)}</td>
                    <td style={{ color: u.cardId ? 'var(--text)' : 'var(--muted)' }}>{u.cardId || 'none'}</td>
                    <td>
                      <div className="row-actions">
                        <button className="btn" onClick={() => edit(u)}>Edit</button>
                        {u.id !== user.id && <button className="btn danger" onClick={() => remove(u)}>Delete</button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <form className="card" onSubmit={save}>
          <div className="ch"><h3>{form.id ? 'Edit user' : 'Add a user'}</h3></div>
          <div className="field"><label htmlFor="un">Name</label><input id="un" type="text" value={form.name} onChange={set('name')} required /></div>
          <div className="field"><label htmlFor="ue">Email</label><input id="ue" type="email" value={form.email} onChange={set('email')} required /></div>
          <div className="field">
            <label htmlFor="up">{form.id ? 'New password (leave empty to keep the current one)' : 'Password (at least 8 characters)'}</label>
            <input id="up" type="password" autoComplete="new-password" value={form.password} onChange={set('password')} required={!form.id} />
          </div>
          <div className="field">
            <label htmlFor="ur">Role</label>
            <select id="ur" className="select" value={form.role} onChange={set('role')} disabled={form.id === user.id}>
              {ROLES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          <div className="field"><label htmlFor="uc">Login card ID (optional)</label><input id="uc" type="text" value={form.cardId} onChange={set('cardId')} /></div>
          {error && <p className="form-err" role="alert">{error}</p>}
          <div className="formbtns">
            <button className="btn primary" type="submit" disabled={busy}>{busy ? 'Saving…' : form.id ? 'Save changes' : 'Add user'}</button>
            {form.id && <button className="btn" type="button" onClick={() => { setForm(EMPTY); setError(''); }}>Cancel</button>}
          </div>
          <p className="note">Role changes apply the next time that person signs in.</p>
        </form>
      </div>
    </>
  );
}
