'use client';
import { createContext, useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import Icon from './Icon';
import { MODULES, canUse } from '@/lib/modules';
import { api } from '@/lib/client/api';
import { Spinner } from './ui';

const Ctx = createContext({ user: null, company: {} });
export const useMe = () => useContext(Ctx);

export default function Shell({ children }) {
  const [me, setMe] = useState(null);
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const router = useRouter();
  useEffect(() => { api('/api/me').then(setMe).catch(() => router.push('/login')); }, [router]);
  useEffect(() => setOpen(false), [path]);
  if (!me) return <div style={{ display: 'grid', placeItems: 'center', height: '100vh' }}><Spinner /></div>;
  const mods = MODULES.filter((m) => m.key !== 'masters' && canUse(me.user, m.key));
  const current = MODULES.find((m) => path.startsWith(m.path.split('?')[0])) || (path.startsWith('/admin') ? { name: 'Admin Panel' } : { name: 'Dashboard' });
  const logout = async () => { await api('/api/auth/logout', { method: 'POST' }); router.push('/login'); };
  return (
    <Ctx.Provider value={me}>
      <div className="shell">
        <aside className={'side no-print' + (open ? ' open' : '')}>
          <div className="brand">
            <div className="brand-mark">NT</div>
            <div><div className="brand-name">{(me.company?.name || 'NEHAL TOOLS').toUpperCase()}</div><div className="brand-sub">Business Control Center</div></div>
          </div>
          <nav className="nav">
            <Link href="/" className={path === '/' ? 'active' : ''}><Icon name="home" />Dashboard</Link>
            <div className="nav-label">Modules</div>
            {mods.map((m) => (
              <Link key={m.key} href={m.path} className={path.startsWith(m.path) ? 'active' : ''}><Icon name={m.icon} />{m.short}</Link>
            ))}
            {(me.user.isAdmin || canUse(me.user, 'masters')) && (
              <>
                <div className="nav-label">Administration</div>
                <Link href="/admin" className={path.startsWith('/admin') ? 'active' : ''}><Icon name="admin" />{me.user.isAdmin ? 'Admin Panel' : 'Masters'}</Link>
              </>
            )}
          </nav>
          <div className="side-foot">
            <div className="row"><Icon name="user" size={16} /><div className="grow"><div style={{ color: '#fff', fontWeight: 600 }}>{me.user.name}</div><div style={{ color: '#7f90a5' }}>{me.user.isAdmin ? 'Administrator' : me.user.role || 'User'}</div></div>
              <button className="btn ghost icon" style={{ color: '#c8d3e0' }} title="Log out" onClick={logout}><Icon name="logout" /></button></div>
          </div>
        </aside>
        <div className="main">
          <header className="topbar no-print">
            <button className="btn ghost icon hamb" onClick={() => setOpen((o) => !o)}><Icon name="menu" /></button>
            <div><div className="crumb">Nehal Tools</div><h1>{current.name}</h1></div>
            <div className="grow" />
            <span className="muted small">{new Date().toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}</span>
          </header>
          <main className="content">{children}</main>
        </div>
      </div>
    </Ctx.Provider>
  );
}

export function Guard({ module, children }) {
  const { user } = useMe();
  if (!canUse(user, module)) return <div className="notice red">You do not have access to this module. Ask the admin to give access.</div>;
  return children;
}
