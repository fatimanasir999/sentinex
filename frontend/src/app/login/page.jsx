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
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (ready && token) router.replace('/dashboard'); }, [ready, token, router]);

  function switchMode() { setCardMode((m) => !m); setError(''); }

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
    <main className="lg">
      <aside className="lg-side">
        <div className="lp-brand"><Logo /><span>Sentinex</span></div>
        <div>
          <h1>Welcome back.</h1>
          <p>Sign in to see what the cameras picked up, review open cases and run a new video through the detector.</p>
        </div>
        <span />
      </aside>

      <section className="lg-main">
        <form onSubmit={onSubmit} noValidate>
          <h2>Sign in</h2>
          {cardMode ? (
            <>
              <label htmlFor="cd">Card ID</label>
              <input id="cd" type="text" autoFocus autoComplete="off" placeholder="Scan your card or type its ID" value={cardId} onChange={(e) => setCardId(e.target.value)} />
            </>
          ) : (
            <>
              <label htmlFor="em">Email</label>
              <input id="em" type="email" placeholder="name@company.com" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
              <label htmlFor="pw">Password</label>
              <input id="pw" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </>
          )}
          <p className="lg-err" role="alert">{error}</p>
          <button className="lp-btn block" type="submit" disabled={busy}>{busy ? 'Signing in…' : cardMode ? 'Sign in with card' : 'Sign in'}</button>
          <button className="lg-alt" type="button" onClick={switchMode}>{cardMode ? 'Use email and password instead' : 'Use my login card instead'}</button>
          <p className="lg-hint">
            {USE_DEMO ? 'Demo mode: anything you type will work.'
              : cardMode ? 'A card reader types the ID for you, so just scan.'
              : 'Trying it out? admin@sentinex.com / admin123'}
          </p>
        </form>
      </section>
    </main>
  );
}
