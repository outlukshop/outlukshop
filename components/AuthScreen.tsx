'use client';

import { FormEvent, useState } from 'react';

type Mode = 'login' | 'setup' | 'database' | 'migration';

export default function AuthScreen({ mode }: { mode: Mode }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const payload = Object.fromEntries(form.entries());
    try {
      const response = await fetch(mode === 'setup' ? '/api/auth/setup' : '/api/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'We could not complete that request.');
      window.location.assign('/workspace.html');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Please try again.');
      setBusy(false);
    }
  }

  const isSetup = mode === 'setup';
  const isBlocked = mode === 'database' || mode === 'migration';

  return <main className="auth-shell">
    <aside className="auth-aside">
      <div className="auth-brand"><span className="auth-mark">O</span><span>OUTLUK<span className="brand-dot">.</span></span></div>
      <div className="auth-aside-copy">
        <span className="auth-kicker">YOUR SHOP, IN FOCUS</span>
        <h1>A clearer view<br />of the work<br />behind the shop.</h1>
        <p>Stock, buying, spending, and the next good idea. All in one private workspace.</p>
      </div>
      <div className="auth-aside-foot"><span className="auth-orbit" />Private owner workspace <span>·</span> Built for OUTLUK</div>
    </aside>
    <section className="auth-main">
      <div className="auth-card-wrap">
        <div className="auth-card">
          <div className="auth-mobile-brand"><span className="auth-mark">O</span><span>OUTLUK<span className="brand-dot">.</span></span></div>
          {mode === 'login' && <>
            <div className="auth-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg></div>
            <p className="auth-eyebrow">OWNER SIGN IN</p><h2>Welcome back</h2><p className="auth-intro">Sign in to continue to your OUTLUK workspace.</p>
            <form onSubmit={submit} className="auth-form">
              <label>Email address<input type="email" name="email" autoComplete="username" placeholder="you@example.com" required maxLength={200} /></label>
              <label>Password<span className="password-wrap"><input type={showPassword ? 'text' : 'password'} name="password" autoComplete="current-password" placeholder="Your password" required maxLength={72} /><button type="button" className="password-toggle" onClick={() => setShowPassword(v => !v)}>{showPassword ? 'Hide' : 'Show'}</button></span></label>
              {error && <p className="auth-error" role="alert">{error}</p>}
              <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14m-7-7 7 7-7 7"/></svg></button>
            </form>
            <div className="auth-secure"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>Your shop records are private to your owner account.</div>
          </>}
          {mode === 'setup' && <>
            <div className="auth-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/><path d="m19 14 1 2.5 2.5 1-2.5 1L19 21l-1-2.5-2.5-1 2.5-1L19 14Z"/></svg></div>
            <p className="auth-eyebrow">ONE-TIME OWNER SETUP</p><h2>Make OUTLUK yours</h2><p className="auth-intro">Create the private owner account. This setup closes after the first account is made.</p>
            <form onSubmit={submit} className="auth-form">
              <label>Your name<input name="displayName" autoComplete="name" placeholder="Owner name" required maxLength={80} /></label>
              <label>Shop name<input name="shopName" defaultValue="OUTLUK" autoComplete="organization" required maxLength={80} /></label>
              <label>Email address<input type="email" name="email" autoComplete="email" placeholder="you@example.com" required maxLength={200} /></label>
              <label>Password<span className="password-wrap"><input type={showPassword ? 'text' : 'password'} name="password" autoComplete="new-password" minLength={12} maxLength={72} placeholder="At least 12 characters" required /><button type="button" className="password-toggle" onClick={() => setShowPassword(v => !v)}>{showPassword ? 'Hide' : 'Show'}</button></span><small>Use a unique password you do not use for another account.</small></label>
              <label>One-time setup key<span className="password-wrap"><input type={showPassword ? 'text' : 'password'} name="setupToken" autoComplete="off" placeholder="The SETUP_TOKEN from your environment" required /><button type="button" className="password-toggle" onClick={() => setShowPassword(v => !v)}>{showPassword ? 'Hide' : 'Show'}</button></span><small>Set this secret in Vercel before opening the deployed app.</small></label>
              {error && <p className="auth-error" role="alert">{error}</p>}
              <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Creating secure account…' : 'Create owner account'}<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14m-7-7 7 7-7 7"/></svg></button>
            </form>
            <div className="auth-secure"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>The password is stored as a one-way hash in Neon.</div>
          </>}
          {mode === 'database' && <>
            <div className="auth-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/></svg></div>
            <p className="auth-eyebrow">DATABASE CONNECTION</p><h2>Connect your Neon database</h2><p className="auth-intro">Add DATABASE_URL and AUTH_SECRET to your local environment or Vercel project settings, then reload this page.</p>
            <div className="setup-instructions"><strong>Required environment variables</strong><code>DATABASE_URL</code><code>AUTH_SECRET</code><code>SETUP_TOKEN</code><span>Copy the pooled connection string from Neon. Keep these values private and do not commit them to GitHub.</span></div>
          </>}
          {mode === 'migration' && <>
            <div className="auth-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M12 9v4m0 4h.01"/><path d="M10.3 3.9 2.3 18A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3.1l-8-14a2 2 0 0 0-3.4 0Z"/></svg></div>
            <p className="auth-eyebrow">NEON SETUP NEEDED</p><h2>Prepare your database</h2><p className="auth-intro">The app is connected to Neon, but its OUTLUK tables are not ready yet.</p>
            <div className="setup-instructions"><strong>Run the schema once</strong><span>Open the SQL Editor in your Neon project, paste the contents of <b>db/schema.sql</b>, run it, then refresh this page.</span></div>
          </>}
          <p className="auth-copyright">OUTLUK OWNER WORKSPACE <span>·</span> PRIVATE SHOP MANAGEMENT</p>
        </div>
      </div>
      <div className="auth-bottom"><span>OUTLUK <b>·</b> Owner workspace</span><span>Private by design</span></div>
    </section>
  </main>;
}
