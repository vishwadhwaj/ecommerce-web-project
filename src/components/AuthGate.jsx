import React, { useEffect, useState } from 'react';
import { ArrowRight, Check, Mail, MoveLeft, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import AdminDashboard from './AdminDashboard.jsx';
import App from '../App.jsx';

export default function AuthGate() {
  const [user, setUser] = useState(null);
  const [mode, setMode] = useState('register');
  const [verifyEmail, setVerifyEmail] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    apiRequest('/auth/me')
      .then(data => setUser(data.user))
      .catch(() => {})
      .finally(() => setCheckingSession(false));
  }, []);

  const beginRegister = async event => {
    event.preventDefault();
    setError('');
    setNotice('');
    const form = new FormData(event.currentTarget);
    const password = String(form.get('password'));
    if (password !== form.get('confirmPassword')) {
      setError('Those passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const result = await apiRequest('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name: form.get('name'), email: form.get('email'), password }),
      });
      setVerifyEmail(result.email);
      setNotice(result.message);
      setMode('verify');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const finishVerification = async event => {
    event.preventDefault();
    setError('');
    setBusy(true);
    const code = new FormData(event.currentTarget).get('code');
    try {
      const result = await apiRequest('/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ email: verifyEmail, code }),
      });
      setUser(result.user);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const resendCode = async () => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const result = await apiRequest('/auth/resend-otp', {
        method: 'POST',
        body: JSON.stringify({ email: verifyEmail }),
      });
      setNotice(result.message);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const signIn = async event => {
    event.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    const form = new FormData(event.currentTarget);
    try {
      const result = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: form.get('email'), password: form.get('password') }),
      });
      setUser(result.user);
    } catch (requestError) {
      if (requestError.code === 'EMAIL_NOT_VERIFIED') {
        setVerifyEmail(requestError.email || String(form.get('email')).trim().toLowerCase());
        setMode('verify');
      }
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    try { await apiRequest('/auth/logout', { method: 'POST', body: '{}' }); } catch {}
    setUser(null);
    setMode('login');
    setNotice('You have signed out.');
  };

  if (checkingSession) return <main className="auth-loading"><span className="auth-loader"/>Preparing your Morrow account…</main>;
  if (user?.role === 'admin') return <AdminDashboard user={user} onLogout={signOut} />;
  if (user) return <App user={user} onLogout={signOut} onUserUpdate={setUser} />;

  return <main className="auth-page">
    <div className="auth-decoration"><span className="auth-decoration-label">MORROW / EVERYDAY OBJECTS</span><div><span>A little more</span><em>intentional.</em></div><p>Thoughtful things for a slower kind of living.</p><span className="auth-decoration-foot">LESS, BUT BETTER — SINCE 2025</span></div>
    <section className="auth-panel">
      <a className="wordmark auth-wordmark" href="#top">morrow<span>®</span></a>
      {mode === 'register' && <>
        <span className="eyebrow"><span className="dot"/> NEW AROUND HERE?</span>
        <h1>Create your account</h1>
        <p className="auth-copy">Join us for thoughtful finds and little everyday rituals.</p>
        {error && <p className="auth-message error" role="alert">{error}</p>}
        {notice && <p className="auth-message success" role="status">{notice}</p>}
        <form className="auth-form" onSubmit={beginRegister}>
          <label>Full name<input name="name" autoComplete="name" placeholder="Your name" required minLength="2" maxLength="100"/></label>
          <label>Email address<input name="email" type="email" autoComplete="email" placeholder="you@example.com" required/></label>
          <label>Password<input name="password" type="password" autoComplete="new-password" placeholder="At least 10 characters" required minLength="10" maxLength="200"/></label>
          <label>Confirm password<input name="confirmPassword" type="password" autoComplete="new-password" placeholder="Enter your password again" required minLength="10" maxLength="200"/></label>
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Creating account…' : 'Create account'} <ArrowRight size={16}/></button>
          <p className="auth-legal">We’ll use your email to verify your account. The store admin can see your email and visit count while you’re signed in.</p>
        </form>
        <p className="auth-switch">Already have an account? <button onClick={() => {setMode('login');setError('');setNotice('')}}>Sign in</button></p>
      </>}

      {mode === 'login' && <>
        <span className="eyebrow"><span className="dot"/> WELCOME BACK</span>
        <h1>Sign in</h1>
        <p className="auth-copy">Pick up where you left off.</p>
        {error && <p className="auth-message error" role="alert">{error}</p>}
        {notice && <p className="auth-message success" role="status">{notice}</p>}
        <form className="auth-form" onSubmit={signIn}>
          <label>Email address<input name="email" type="email" autoComplete="email" placeholder="you@example.com" required/></label>
          <label>Password<input name="password" type="password" autoComplete="current-password" placeholder="Your password" required/></label>
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'} <ArrowRight size={16}/></button>
        </form>
        <p className="auth-switch">New to Morrow? <button onClick={() => {setMode('register');setError('');setNotice('')}}>Create an account</button></p>
      </>}

      {mode === 'verify' && <>
        <span className="auth-round-icon"><Mail size={21}/></span>
        <span className="eyebrow"><span className="dot"/> ONE LAST STEP</span>
        <h1>Check your inbox</h1>
        <p className="auth-copy">Enter the six-digit verification code sent to <strong>{verifyEmail}</strong>.</p>
        {error && <p className="auth-message error" role="alert">{error}</p>}
        {notice && <p className="auth-message success" role="status">{notice}</p>}
        <form className="auth-form" onSubmit={finishVerification}>
          <label>Verification code<input name="code" inputMode="numeric" autoComplete="one-time-code" placeholder="000000" required pattern="[0-9]{6}" maxLength="6" autoFocus/></label>
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Verifying…' : 'Verify email'} <Check size={16}/></button>
        </form>
        <button className="auth-text-button" onClick={resendCode} disabled={busy}>Send a new code</button>
        <button className="auth-back" onClick={() => {setMode('register');setError('');setNotice('')}}><MoveLeft size={14}/> Back to sign up</button>
      </>}
      <div className="auth-security"><ShieldCheck size={14}/> Your account is protected with secure sign-in.</div>
    </section>
  </main>;
}
