'use client';
import Link from 'next/link';
import { useMe } from '@/components/Shell';
import { MODULES, canUse } from '@/lib/modules';
import { api } from '@/lib/client/api';
import { useLoad, Stat, Card, Spinner, Badge } from '@/components/ui';
import Icon from '@/components/Icon';
import { inr0, dmy } from '@/lib/shared/format';

export default function Dashboard() {
  const { user } = useMe();
  const { data: d, loading } = useLoad(() => api('/api/dashboard'), []);
  const mods = MODULES.filter((m) => m.key !== 'masters' && canUse(user, m.key));
  const kpi = (key) => {
    if (!d) return null;
    switch (key) {
      case 'so': return d.so && [['Orders this month', d.so.thisMonth], ['Items', d.so.items]];
      case 'receivables': return d.receivables && [['Outstanding ₹', inr0(d.receivables.total)], ['Overdue ₹', inr0(d.receivables.overdue)]];
      case 'quotations': return d.quotations && [['Open', d.quotations.open], ['Follow-ups due', d.quotations.dueFollow]];
      case 'plating': return d.plating && [['Open orders', d.plating.open], ['Pending kg', inr0(d.plating.pendingKg)]];
      case 'mail': return d.mail && [['Inquiries (7 days)', d.mail.inquiries7]];
      case 'hr': return d.hr && [['Employees', d.hr.employees], ['Missing punch', d.hr.missing]];
      case 'discounts': return d.discounts && [['Parties', d.discounts.parties]];
      default: return null;
    }
  };
  const alerts = [];
  if (d?.receivables?.nSoonParties) alerts.push({ tone: 'amber', icon: 'bell', text: `${d.receivables.nSoonParties} parties have bills due in the next few days — send reminders`, href: '/receivables?view=due' });
  if (d?.receivables?.nOverParties) alerts.push({ tone: 'red', icon: 'warn', text: `${d.receivables.nOverParties} parties are overdue (₹ ${inr0(d.receivables.overdue)})`, href: '/receivables?view=overdue' });
  if (d?.quotations?.dueFollow) alerts.push({ tone: 'amber', icon: 'clock', text: `${d.quotations.dueFollow} quotation follow-ups are due today or earlier`, href: '/quotations?view=due' });
  if (d?.hr?.missing) alerts.push({ tone: 'red', icon: 'hr', text: `${d.hr.missing} missing punches on ${dmy(d.hr.date)} — fix in attendance`, href: '/hr?tab=attendance' });
  if (d?.plating?.toVerify) alerts.push({ tone: 'blue', icon: 'check', text: `${d.plating.toVerify} plating receipts waiting for bill check / OK`, href: '/plating?tab=orders' });
  return (
    <div className="col gap-l">
      <div className="row between wrap">
        <div><h2 style={{ margin: 0, fontSize: 20 }}>Welcome, {user.name}</h2><div className="muted">Here is what needs attention today.</div></div>
        {loading && <Spinner />}
      </div>
      {d && (
        <div className="grid g4">
          {d.receivables && <Stat label="Total receivable" value={'₹ ' + inr0(d.receivables.total)} sub={`${d.receivables.parties} parties`} tone="blue" />}
          {d.receivables && <Stat label="Overdue" value={'₹ ' + inr0(d.receivables.overdue)} sub={`${d.receivables.nOverParties} parties overdue`} tone="red" />}
          {d.quotations && <Stat label="Quotations open" value={d.quotations.open} sub={`${d.quotations.dueFollow} follow-ups due`} tone="amber" />}
          {d.hr && <Stat label={'Attendance ' + dmy(d.hr.date)} value={`${d.hr.present}/${d.hr.employees}`} sub={`${d.hr.missing} missing punch · ${d.hr.absent} absent`} tone="green" />}
          {!d.receivables && d.plating && <Stat label="Plating pending" value={inr0(d.plating.pendingKg) + ' kg'} sub={`${d.plating.open} open orders`} tone="violet" />}
        </div>
      )}
      {alerts.length > 0 && (
        <Card title="Action needed" flush>
          {alerts.map((a, i) => (
            <Link key={i} href={a.href} className="list-item row" style={{ color: 'inherit' }}>
              <Badge tone={a.tone}><Icon name={a.icon} size={13} /></Badge>
              <span className="grow">{a.text}</span>
              <Icon name="arrowRight" size={16} />
            </Link>
          ))}
        </Card>
      )}
      <div>
        <div className="row mb"><h3 style={{ margin: 0, fontSize: 15 }}>Modules</h3></div>
        <div className="grid g4">
          {mods.map((m) => (
            <Link key={m.key} href={m.path} className="tile">
              <div className="row"><div className="ic"><Icon name={m.icon} /></div><div className="grow"><h4>{m.name}</h4></div></div>
              <p>{m.desc}</p>
              <div className="kpis">{(kpi(m.key) || [['Open', '→']]).map(([l, v]) => <div key={l}><b>{v}</b><span className="muted">{l}</span></div>)}</div>
            </Link>
          ))}
          {user.isAdmin && (
            <Link href="/admin" className="tile">
              <div className="row"><div className="ic"><Icon name="admin" /></div><h4>Admin Panel</h4></div>
              <p>Users, roles, module access, integrations (OpenAI, Gmail) and masters.</p>
              <div className="kpis"><div><b>→</b><span className="muted">Manage</span></div></div>
            </Link>
          )}
        </div>
      </div>
      {d?.receivables?.top?.length > 0 && (
        <Card title="Top overdue parties">
          <div className="col">
            {d.receivables.top.filter((t) => t.overdue > 0).map((t) => {
              const max = d.receivables.top[0].overdue || 1;
              return (
                <div key={t.name} className="row">
                  <div style={{ width: 280 }} className="small bold">{t.name}</div>
                  <div className="bar grow"><i style={{ width: (t.overdue / max) * 100 + '%', background: 'var(--red)' }} /></div>
                  <div className="num small" style={{ width: 120 }}>₹ {inr0(t.overdue)}</div>
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}
