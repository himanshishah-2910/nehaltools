'use client';
import Link from 'next/link';
import { useMe } from '@/components/Shell';
import { MODULES, canUse } from '@/lib/modules';
import { api } from '@/lib/client/api';
import { useLoad } from '@/components/ui';
import Icon from '@/components/Icon';

const SHORT = {
  so: 'SO / PO PDF to Miracle Excel in one click.',
  receivables: 'Credit, due dates and payment reminder mails.',
  quotations: 'Quotations, makers and follow-ups.',
  plating: 'Plating out & in, slips, labels and stickers.',
  mail: 'Inbox with AI assistant and inquiries.',
  hr: 'Attendance, payroll, loans and salary slips.',
  discounts: 'Party-wise discounts in one place.',
};

export default function Home() {
  const { user } = useMe();
  const { data: d } = useLoad(() => api('/api/dashboard').catch(() => ({})), []);
  const action = {
    receivables: (d?.receivables?.nSoonParties || 0) + (d?.receivables?.nOverParties || 0),
    quotations: d?.quotations?.dueFollow || 0,
    hr: d?.hr?.missing || 0,
    plating: d?.plating?.toVerify || 0,
  };
  const tiles = MODULES.filter((m) => m.key !== 'masters' && canUse(user, m.key));
  const showAdmin = user.isAdmin || canUse(user, 'masters');
  return (
    <div className="col gap-l">
      <div className="home-head"><h2>Welcome, {user.name}</h2><span className="muted">Open a module to start.</span></div>
      <div className="tiles">
        {tiles.map((m) => (
          <Link key={m.key} href={m.path} className="btile">
            <div className="bic"><Icon name={m.icon} /></div>
            <h3>{m.short === 'SO → Miracle' ? 'SO → Miracle' : m.name}</h3>
            <p>{SHORT[m.key] || m.desc}</p>
            <div className="bfoot">
              {action[m.key] > 0 && <span className="act">{action[m.key]} pending</span>}
              <span className="open">Open <Icon name="arrowRight" /></span>
            </div>
          </Link>
        ))}
        {showAdmin && (
          <Link href="/admin" className="btile">
            <div className="bic"><Icon name="admin" /></div>
            <h3>{user.isAdmin ? 'Admin Panel' : 'Masters'}</h3>
            <p>{user.isAdmin ? 'Users, roles, access, integrations and masters.' : 'Client and product master.'}</p>
            <div className="bfoot"><span className="open">Open <Icon name="arrowRight" /></span></div>
          </Link>
        )}
      </div>
    </div>
  );
}
