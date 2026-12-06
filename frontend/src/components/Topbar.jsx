'use client';
import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { D, TITLES } from '@/lib/constants';
import { useClock } from '@/hooks/useClock';
import { initials } from '@/lib/utils';
import Icon from './Icon';

const ROLE = { ADMIN: 'Admin', SUPERVISOR: 'Supervisor', VIEWER: 'Viewer' };

export default function Topbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { data, user, logout, setIncidentFilter, setSearch } = useApp();
  const [q, setQ] = useState('');
  const box = useRef(null);
  const now = useClock();
  const name = user?.name || 'Admin';
  const urgent = data.incidents.filter((x) => x.status === 'open' && x.severity === 'high' && x.ts >= data.now - D).length;

  /* press "/" anywhere to jump to the search box */
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey) return;
      const t = e.target.tagName;
      if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return;
      e.preventDefault(); box.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const go = (e) => {
    e.preventDefault();
    setSearch(q.trim()); setIncidentFilter('all');
    router.push('/incidents');
  };

  return (
    <div className="topbar">
      <h2>SENTINEX <span>/</span> <b>{TITLES[pathname] || 'SENTINEX'}</b></h2>
      <div className="sp" />
      <span className="clock">
        {now ? now.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) + ' · ' + now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : ''}
      </span>
      <form onSubmit={go} className="sform">
        <input ref={box} className="search" placeholder="Search incidents" aria-label="Search incidents" value={q} onChange={(e) => setQ(e.target.value)} />
        <kbd className="kbd">/</kbd>
      </form>
      <button className="iconbtn" aria-label="Open incidents" title="High-severity incidents still open (24 h)" onClick={() => { setSearch(''); setIncidentFilter('open'); router.push('/incidents'); }}>
        <Icon name="bell" strokeWidth={2} />{urgent > 0 && <span className="badge">{urgent}</span>}
      </button>
      <div className="chip-user">
        <span className="avatar sm">{initials(name)}</span>
        <span className="cu-t"><b>{name}</b><small>{ROLE[user?.role] || 'Admin'}</small></span>
        <button className="cu-out" aria-label="Log out" title="Log out" onClick={() => { logout(); router.replace('/login'); }}><Icon name="logout" strokeWidth={2} /></button>
      </div>
    </div>
  );
}
