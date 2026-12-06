'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { USE_DEMO } from '@/lib/constants';
import Logo from '@/components/Logo';

export default function LoginPage() {
  const router = useRouter();
  const { ready, token, login, cardLogin } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [cardMode, setCardMode] = useState(false);
  const [cardId, setCardId] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (ready && token) router.replace('/dashboard'); }, [ready, token, router]);

  function pick(card) { setCardMode(card); setError(''); }

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    if (cardMode) {
      if (!cardId.trim() && !USE_DEMO) return setError('Scan your card, or type the ID printed on it.');
      setBusy(true);
      try { await cardLogin(cardId.trim()); router.replace('/dashboard'); }
      catch (err) { setError(err.message); }
      finally { setBusy(false); }
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('That email address does not look right.');
    if (!password) return setError('Type your password to continue.');
    setBusy(true);
    try { await login(email.trim(), password); router.replace('/dashboard'); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return (
    <main className="sg">
      <aside className="sg-side">
        <div className="sg-brand"><Logo /><span>SENTINEX</span></div>

        <div className="sg-mid">
          <div>
            <h1>See every safety gap before it becomes an incident.</h1>
            <p className="lead">Drop in a recording. SENTINEX finds who was missing a helmet, vest, gloves, goggles or safety shoes, and when.</p>
          </div>
          <div className="sg-scene">
            <svg viewBox="0 0 500 190" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Illustration: two workers, one with a helmet and vest, one without a helmet">
              <defs><linearGradient id="sgbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#313a55" /><stop offset=".64" stopColor="#273049" /><stop offset=".64" stopColor="#1f2740" /><stop offset="1" stopColor="#1a2136" /></linearGradient></defs>
              <rect width="500" height="190" fill="url(#sgbg)" />
              <rect x="100" y="104" width="80" height="86" rx="28" fill="#e8742f" /><rect x="100" y="134" width="80" height="6" fill="#f3e9c2" />
              <circle cx="140" cy="80" r="21" fill="#c99a76" /><path d="M117 77a23 23 0 0 1 46 0Z" fill="#f2c230" />
              <rect x="310" y="104" width="82" height="86" rx="28" fill="#59627e" /><circle cx="351" cy="80" r="21" fill="#b98a68" />
              <path d="M331 75c4-18 36-18 40 0-9-7-31-7-40 0Z" fill="#2c2420" />
              <rect x="92" y="48" width="96" height="140" rx="6" fill="none" stroke="#4fae83" strokeWidth="2.5" />
              <rect x="92" y="26" width="124" height="20" rx="4" fill="#4fae83" /><text x="99" y="40" fontFamily="sans-serif" fontSize="11.5" fontWeight="700" fill="#0f2a1d">Helmet + Vest 94%</text>
              <rect x="302" y="48" width="98" height="140" rx="6" fill="none" stroke="#e0705f" strokeWidth="2.5" strokeDasharray="7 4" />
              <rect x="302" y="26" width="106" height="20" rx="4" fill="#e0705f" /><text x="309" y="40" fontFamily="sans-serif" fontSize="11.5" fontWeight="700" fill="#3a0f0a">No helmet · 88%</text>
            </svg>
            <div className="cap"><span>Sample analysis · CAM-01</span><span>1 case flagged</span></div>
          </div>
        </div>

        <div className="sg-foot">Video analysis &nbsp;·&nbsp; Live dashboard &nbsp;·&nbsp; Role based access</div>
      </aside>

      <section className="sg-main">
        <div className="sg-card">
          <div>
            <h2>Sign in</h2>
            <p className="sub">Welcome back. Pick up where you left off.</p>
          </div>

          <div className="sg-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={!cardMode} className={cardMode ? '' : 'on'} onClick={() => pick(false)}>Email</button>
            <button type="button" role="tab" aria-selected={cardMode} className={cardMode ? 'on' : ''} onClick={() => pick(true)}>Login card</button>
          </div>

          <form className="sg-form" onSubmit={onSubmit} noValidate>
            {cardMode ? (
              <div className="sg-field">
                <label htmlFor="cd">Card ID</label>
                <input id="cd" type="text" autoFocus autoComplete="off" placeholder="Scan your card or type its ID" value={cardId} onChange={(e) => setCardId(e.target.value)} />
                <small>A card reader types the ID for you, so just scan.</small>
              </div>
            ) : (
              <>
                <div className="sg-field">
                  <label htmlFor="em">Email</label>
                  <input id="em" type="email" placeholder="name@company.com" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <div className="sg-field">
                  <div className="row"><label htmlFor="pw">Password</label><button type="button" className="show" onClick={() => setShow((s) => !s)}>{show ? 'Hide' : 'Show'}</button></div>
                  <input id="pw" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
                </div>
              </>
            )}
            <p className="sg-err" role="alert">{error}</p>
            <button className="sg-go" type="submit" disabled={busy}>{busy ? 'Signing in…' : cardMode ? 'Sign in with card' : 'Sign in'}</button>
          </form>

          <p className="sg-note">
            {USE_DEMO ? 'Demo mode: anything you type will work.' : 'Need an account? Ask your admin to add you.'}
          </p>
        </div>
      </section>
    </main>
  );
}
