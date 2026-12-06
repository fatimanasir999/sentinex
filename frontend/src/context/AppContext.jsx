'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { USE_DEMO } from '@/lib/constants';
import { generateDemo } from '@/lib/demoData';
import { computeView } from '@/lib/analytics';

const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);

const TOKEN_KEY = 'sentinex_token';
const USER_KEY = 'sentinex_user';

export function AppProvider({ children }) {
  const [ready, setReady] = useState(false);       // localStorage has been read
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [data, setData] = useState(null);          // { now, cameras, incidents, checks, workers }
  const [loadError, setLoadError] = useState(null);

  /* shared filters + UI state */
  const [range, setRange] = useState('7d');
  const [camera, setCamera] = useState('all');
  const [incidentFilter, setIncidentFilter] = useState('all');
  const [drawerId, setDrawerId] = useState(null);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState(null);

  useEffect(() => {
    try {
      const t = localStorage.getItem(TOKEN_KEY), u = localStorage.getItem(USER_KEY);
      if (t && u) { setToken(t); setUser(JSON.parse(u)); }
    } catch {}
    setReady(true);
  }, []);

  const logout = useCallback(() => {
    try { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY); } catch {}
    setToken(null); setUser(null); setData(null); setDrawerId(null);
  }, []);

  const load = useCallback(async () => {
    if (!token) return;
    setLoadError(null);
    try {
      setData(USE_DEMO ? generateDemo() : await api.bootstrap(token));
    } catch (e) {
      if (e.status === 401) logout();
      else setLoadError(e.message);
    }
  }, [token, logout]);

  useEffect(() => { if (token) load(); }, [token, load]);

  const finishLogin = useCallback((res) => {
    try { localStorage.setItem(TOKEN_KEY, res.token); localStorage.setItem(USER_KEY, JSON.stringify(res.user)); } catch {}
    setToken(res.token); setUser(res.user);
  }, []);

  const login = useCallback(async (email, password) => {
    if (USE_DEMO) return finishLogin({ token: 'demo', user: { name: 'Admin', role: 'ADMIN' } });
    finishLogin(await api.login(email, password));
  }, [finishLogin]);

  const cardLogin = useCallback(async (cardId) => {
    if (USE_DEMO) return finishLogin({ token: 'demo', user: { name: 'Admin', role: 'ADMIN' } });
    finishLogin(await api.cardLogin(cardId));
  }, [finishLogin]);

  /* Optimistic status change; rolls back if the API refuses. Shows a toast with Undo. */
  const applyStatus = useCallback(async (id, status, prev) => {
    const apply = (st) => setData((d) => ({ ...d, incidents: d.incidents.map((i) => (i.id === id ? { ...i, status: st } : i)) }));
    apply(status);
    if (USE_DEMO) return true;
    try { await api.setIncidentStatus(token, id, status); return true; }
    catch (e) { apply(prev); window.alert(e.message); return false; }
  }, [token]);

  const setIncidentStatus = useCallback(async (id, status) => {
    const old = data.incidents.find((i) => i.id === id)?.status;
    if (!old || old === status) return;
    const ok = await applyStatus(id, status, old);
    if (!ok) return;
    const key = Date.now();
    setToast({ key, text: `${id} marked ${status}`, undo: () => { applyStatus(id, old, status); setToast(null); } });
    setTimeout(() => setToast((t) => (t && t.key === key ? null : t)), 6000);
  }, [data, applyStatus]);

  /* Camera add / edit / delete. In demo mode they only change the data held in the browser. */
  const saveCamera = useCallback(async (id, body) => {
    if (USE_DEMO) {
      setData((d) => {
        if (id) return { ...d, cameras: d.cameras.map((c) => (c.id === id ? { ...c, ...body } : c)) };
        const n = d.cameras.reduce((m, c) => Math.max(m, parseInt(c.id.replace(/\D/g, ''), 10) || 0), 0) + 1;
        return { ...d, cameras: [...d.cameras, { id: 'CAM-' + String(n).padStart(2, '0'), ...body }] };
      });
      return;
    }
    if (id) await api.updateCamera(token, id, body); else await api.createCamera(token, body);
    await load();
  }, [token, load]);

  const removeCamera = useCallback(async (id) => {
    if (USE_DEMO) {
      setData((d) => ({ ...d, cameras: d.cameras.filter((c) => c.id !== id), incidents: d.incidents.filter((i) => i.camera !== id) }));
      return;
    }
    await api.deleteCamera(token, id);
    await load();
  }, [token, load, data]);

  const view = useMemo(() => (data ? computeView(data, range, camera) : null), [data, range, camera]);

  const value = {
    ready, token, user, data, view, loadError, reload: load, saveCamera, removeCamera,
    login, cardLogin, logout,
    range, setRange, camera, setCamera, incidentFilter, setIncidentFilter,
    drawerId, setDrawerId, setIncidentStatus, search, setSearch, toast, setToast
  };
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
