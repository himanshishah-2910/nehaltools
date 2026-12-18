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
  const path = usePathname();
  const router = useRouter();
  useEffect(() => { api('/api/me').then(setMe).catch(() => router.push('/login')); }, [router]);
  if (!me) return <div style={{ display: 'grid', placeItems: 'center', height: '100vh' }}><Spinner /></div>;
  const current = MODULES.find((m) => path.startsWith(m.path.split('?')[0])) || (path.startsWith('/admin') ? { name: 'Admin Panel', icon: 'admin' } : { name: 'Dashboard' });
  const logout = async () => { await api('/api/auth/logout', { method: 'POST' }); router.push('/login'); };
  const isHome = path === '/';
  return (
    <Ctx.Provider value={me}>
      <div className="shell">
        <div className="main">
          <header className="topbar no-print">
            <Link href="/" className="row" style={{ color: 'inherit', gap: 10 }}>
              <div className="brand-mark">NT</div>
              <div className="brand-title">Nehal Tools</div>
            </Link>
            {!isHome && (
              <>
                <span className="topsep" />
                <Link href="/" className="btn sm"><Icon name="home" /><span className="hide-sm">All modules</span></Link>
                <h1 className="mod-title">{current.name}</h1>
              </>
            )}
            <div className="grow" />
            <span className="muted small hide-sm">{new Date().toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}</span>
            {(me.user.isAdmin || canUse(me.user, 'masters')) && <Link href="/admin" className={'btn sm' + (path.startsWith('/admin') ? ' primary' : '')}><Icon name="admin" /><span className="hide-sm">{me.user.isAdmin ? 'Admin' : 'Masters'}</span></Link>}
            <div className="row" style={{ gap: 6 }}><Icon name="user" size={16} /><span className="small bold hide-sm">{me.user.name}</span></div>
            <button className="btn ghost icon" title="Log out" onClick={logout}><Icon name="logout" /></button>
          </header>
          <main className="content">{!isHome && <div className="show-sm mob-title">{current.name}</div>}{children}</main>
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
