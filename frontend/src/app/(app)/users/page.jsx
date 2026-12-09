'use client';
import { useCallback, useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { api } from '@/lib/api';
import { CARD_LOGIN, USE_DEMO } from '@/lib/constants';
import { checkEmail, checkName, checkPassword, EMAIL_MAX, NAME_MAX, PASSWORD_MAX } from '@/lib/validate';
import PageHeader from '@/components/FilterBar';
import PasswordInput from '@/components/PasswordInput';

const ROLES = [['ADMIN', 'Admin'], ['SUPERVISOR', 'Supervisor'], ['VIEWER', 'Viewer']];
const roleName = (r) => ROLES.find((x) => x[0] === r)?.[1] || r;
/* Validation problems and duplicates keep their own message; anything else is the SRS database-error text. */
const saveError = (err) => (err.status && err.status < 500 ? err.message : 'User could not be saved. Please try again.');
const EMPTY = { id: null, name: '', email: '', password: '', role: 'VIEWER', cardId: '' };

export default function UsersPage() {
  const { token, user } = useApp();
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');   // confirmation after a change (UC-08 step 5)
  const [busy, setBusy] = useState(false);
  const isAdmin = user?.role === 'ADMIN';

  const load = useCallback(async () => {
    try { setUsers(await api.users(token)); } catch (e) { setError(e.message); }
  }, [token]);
  useEffect(() => { if (isAdmin && !USE_DEMO) load(); }, [isAdmin, load]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function save(e) {
    e.preventDefault();
    // same rules as the backend; a new password is only checked when one is typed (editing can keep the old one)
    const problem = checkName(form.name) || checkEmail(form.email) || ((!form.id || form.password) ? checkPassword(form.password, form.email) : null);
    if (problem) return setError(problem);
    setError(''); setNotice(''); setBusy(true);
    const body = { name: form.name, email: form.email, role: form.role };
    if (CARD_LOGIN) body.cardId = form.cardId;   // while card login is hidden, leave stored card IDs untouched
    try {
      if (form.id) {
        if (form.password) body.password = form.password;   // left empty = keep the old password
        await api.updateUser(token, form.id, body);
      } else {
        await api.createUser(token, { ...body, password: form.password });
      }
      setForm(EMPTY);
      setNotice(form.id ? `User saved. ${form.name.trim()}'s changes are stored.` : `User saved. ${form.name.trim()} can now sign in.`);
      await load();
    } catch (err) { setError(saveError(err)); }
    finally { setBusy(false); }
  }

  /* Users are never deleted (UC-08): an admin deactivates the account, and can reactivate it later. */
  async function setActive(u, active) {
    if (!active && !window.confirm(`Deactivate ${u.name}? They will be signed out and can't sign in until you reactivate them.`)) return;
    setError(''); setNotice('');
    try {
      await api.updateUser(token, u.id, { active });
      setNotice(active ? `${u.name} is active again and can sign in.` : `${u.name} is deactivated and can no longer sign in.`);
      if (form.id === u.id) setForm(EMPTY);
      await load();
    } catch (err) { setError(saveError(err)); }
  }

  const edit = (u) => { setError(''); setNotice(''); setForm({ id: u.id, name: u.name, email: u.email, password: '', role: u.role, cardId: u.cardId || '' }); };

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
              <thead><tr><th>Name</th><th>Role</th>{CARD_LOGIN && <th>Card ID</th>}<th /></tr></thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} style={{ cursor: 'default' }}>
                    <td style={u.active === false ? { opacity: .55 } : undefined}>{u.name}{u.active === false && <span className="tag-off">Deactivated</span>}<span className="sub2">{u.email}</span></td>
                    <td>{roleName(u.role)}</td>
                    {CARD_LOGIN && <td style={{ color: u.cardId ? 'var(--text)' : 'var(--muted)' }}>{u.cardId || 'none'}</td>}
                    <td>
                      <div className="row-actions">
                        <button className="btn" onClick={() => edit(u)}>Edit</button>
                        {u.id !== user.id && (u.active === false
                          ? <button className="btn" onClick={() => setActive(u, true)}>Reactivate</button>
                          : <button className="btn danger" onClick={() => setActive(u, false)}>Deactivate</button>)}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <form className="card" onSubmit={save} noValidate>
          <div className="ch"><h3>{form.id ? 'Edit user' : 'Add a user'}</h3></div>
          <div className="field"><label htmlFor="un">Name</label><input id="un" type="text" value={form.name} onChange={set('name')} maxLength={NAME_MAX} required /></div>
          <div className="field"><label htmlFor="ue">Email</label><input id="ue" type="email" value={form.email} onChange={set('email')} maxLength={EMAIL_MAX} required /></div>
          <div className="field">
            <label htmlFor="up">{form.id ? 'New password (leave empty to keep the current one)' : 'Password'}</label>
            <PasswordInput id="up" autoComplete="new-password" value={form.password} onChange={set('password')} maxLength={PASSWORD_MAX} required={!form.id} />
            <small className="note">8 to 64 characters, no spaces, with an uppercase letter, a lowercase letter, a number and a symbol. Cannot be the same as the email.</small>
          </div>
          <div className="field">
            <label htmlFor="ur">Role</label>
            <select id="ur" className="select" value={form.role} onChange={set('role')} disabled={form.id === user.id}>
              {ROLES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          {CARD_LOGIN && <div className="field"><label htmlFor="uc">Login card ID (optional)</label><input id="uc" type="text" value={form.cardId} onChange={set('cardId')} /></div>}
          {error && <p className="form-err" role="alert">{error}</p>}
          {notice && <p className="form-ok" role="status">{notice}</p>}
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
