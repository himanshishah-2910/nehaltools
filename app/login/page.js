'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client/api';

export default function Login() {
  const [u, setU] = useState('');
  const [p, setP] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try { await api('/api/auth/login', { method: 'POST', body: { username: u, password: p } }); router.push('/'); }
    catch (er) { setErr(er.message); setBusy(false); }
  };
  return (
    <div className="login-wrap">
      <div className="login-art">
        <div className="row"><div className="brand-mark">NT</div><div><div className="brand-name">NEHAL TOOLS</div><div className="brand-sub">GIDC Makarpura · Vadodara</div></div></div>
        <div>
          <h2>One control center for orders, payments, plating, mail and people.</h2>
          <p style={{ color: '#9fb0c4', maxWidth: 460 }}>Sign in with the user ID and password given by your administrator.</p>
        </div>
        <div className="mods">
          <div>SO → Miracle Excel</div><div>Receivables & Reminders</div><div>Quotation Follow-ups</div><div>Plating In / Out</div><div>Mail Automation AI</div><div>HR · Attendance · Payroll</div>
        </div>
      </div>
      <div className="login-form">
        <form className="login-box card" onSubmit={submit} style={{ padding: 28 }}>
          <h2 style={{ margin: '0 0 4px' }}>Sign in</h2>
          <p className="muted" style={{ marginTop: 0 }}>Nehal Tools Business Dashboard</p>
          <div className="col" style={{ gap: 14, marginTop: 18 }}>
            <label className="field"><span>User ID</span><input className="input" value={u} onChange={(e) => setU(e.target.value)} autoFocus autoComplete="username" /></label>
            <label className="field"><span>Password</span><input className="input" type="password" value={p} onChange={(e) => setP(e.target.value)} autoComplete="current-password" /></label>
            {err && <div className="notice red">{err}</div>}
            <button className="btn primary" style={{ height: 40, justifyContent: 'center' }} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
