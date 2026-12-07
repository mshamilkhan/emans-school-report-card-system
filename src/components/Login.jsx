import { useState } from 'react';
import { login } from '../store.js';

const BASE = import.meta.env.BASE_URL;

export default function Login() {
  const [u, setU] = useState('');
  const [p, setP] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setErr('');
    try { await login(u, p); location.hash = '#/'; }
    catch (x) { setErr(x.message); }
    finally { setBusy(false); }
  }

  return (
    <div className="login">
      <form className="login-card" onSubmit={submit}>
        <img src={BASE + 'assets/crest.png'} alt="" className="login-crest" width="76" height="84" />
        <img src={BASE + 'assets/wordmark.png'} alt="EMANS Educational System" className="login-word" />
        <h1>Report Cards</h1>
        <label>Username<input value={u} onChange={(e) => setU(e.target.value)} autoCapitalize="none" autoComplete="username" required /></label>
        <label>PIN<input value={p} onChange={(e) => setP(e.target.value)} type="password" inputMode="numeric" autoComplete="current-password" required /></label>
        {err ? <div className="form-err">{err}</div> : null}
        <button className="btn primary block" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
      </form>
    </div>
  );
}
