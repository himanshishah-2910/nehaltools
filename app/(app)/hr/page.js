'use client';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Guard } from '@/components/Shell';
import { rec, getSettings } from '@/lib/client/api';
import { Tabs, Spinner, Stat, Card, Badge } from '@/components/ui';
import { DEFAULT_PAYROLL } from '@/lib/shared/payroll';
import { dmy, todayISO, inr } from '@/lib/shared/format';
import Attendance from '@/components/hr/Attendance';
import Payroll from '@/components/hr/Payroll';
import { Employees, Loans, Leaves, HRSettings, Performance } from '@/components/hr/Others';
import { STATUS, ymNow } from '@/components/hr/common';

function HRDash({ hr, go }) {
  const last = hr.attendance.map((a) => a.date).sort().pop() || todayISO();
  const day = hr.attendance.filter((a) => a.date === last);
  const emps = hr.employees.filter((e) => e.active !== false);
  const cnt = (s) => day.filter((a) => a.status === s).length;
  const mpMonth = hr.attendance.filter((a) => a.status === 'MP' && a.date.startsWith(last.slice(0, 7))).length;
  const loansPending = hr.loans.reduce((a, l) => a + Number(l.amount || 0), 0);
  const lastPay = [...hr.payroll].sort((a, b) => b.month.localeCompare(a.month))[0];
  return (
    <div className="col gap-l">
      <div className="grid g5">
        <Stat label="Active employees" value={emps.length} sub={`${hr.employees.length - emps.length} left`} />
        <Stat label={'Present ' + dmy(last)} value={cnt('P') + cnt('HD')} sub={`${cnt('HD')} half day`} tone="green" />
        <Stat label="Missing punch" value={cnt('MP')} sub={`${mpMonth} this month`} tone="red" onClick={() => go('attendance')} />
        <Stat label="Absent" value={Math.max(0, emps.length - day.length) + cnt('A')} tone="grey" />
        <Stat label="Last payroll" value={lastPay ? lastPay.month : '—'} sub={lastPay ? `${lastPay.status} · ₹ ${inr(lastPay.rows.reduce((a, r) => a + r.toPay, 0), 0)}` : 'not run yet'} tone="amber" onClick={() => go('payroll')} />
      </div>
      <Card title={`Punches on ${dmy(last)}`} flush>
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Employee</th><th>Department</th><th>In</th><th>Out</th><th className="num">Hours</th><th className="num">Late (min)</th><th>Status</th></tr></thead>
          <tbody>{emps.map((e) => { const a = day.find((x) => x.empId === e.empId); const t = (m) => (m == null ? '—' : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`); return (
            <tr key={e.empId} className={a?.status === 'MP' ? 'row-red' : ''}><td><b>{e.name}</b></td><td>{e.department}</td><td>{t(a?.inMin)}</td><td>{t(a?.outMin)}</td><td className="num">{a?.hours || ''}</td><td className="num">{a?.lateMin || ''}</td><td>{a ? <Badge tone={STATUS[a.status]?.tone}>{STATUS[a.status]?.label}</Badge> : <Badge>No punch</Badge>}</td></tr>); })}</tbody></table></div>
      </Card>
    </div>
  );
}

function Inner() {
  const sp = useSearchParams();
  const [tab, setTab] = useState(sp.get('tab') || 'dash');
  const [hr, setHr] = useState(null);
  const load = async () => {
    const [employees, attendance, payroll, loans, leaves, holidays, s] = await Promise.all(['employees', 'attendance', 'payroll', 'loans', 'leaves', 'holidays'].map((c) => rec.list(c)).concat(getSettings()));
    const last = attendance.map((a) => a.date).sort().pop();
    setHr((o) => ({ employees, attendance, payroll, loans, leaves, holidays, settings: { ...DEFAULT_PAYROLL, ...(s.payroll || {}) }, ym: o?.ym || (last ? last.slice(0, 7) : ymNow()) }));
  };
  useEffect(() => { load(); }, []);
  if (!hr) return <Spinner />;
  return (
    <>
      <Tabs value={tab} onChange={setTab} tabs={[
        { key: 'dash', label: 'Overview', icon: 'chart' }, { key: 'attendance', label: 'Attendance', icon: 'calendar' }, { key: 'payroll', label: 'Payroll & slips', icon: 'rupee' },
        { key: 'employees', label: 'Employees', icon: 'user', count: hr.employees.filter((e) => e.active !== false).length }, { key: 'loans', label: 'Loans & advances', icon: 'key' },
        { key: 'leaves', label: 'Leave & holidays', icon: 'calendar' }, { key: 'performance', label: 'Performance & reports', icon: 'chart' }, { key: 'settings', label: 'Rules', icon: 'settings' },
      ]} />
      {tab === 'dash' && <HRDash hr={hr} go={setTab} />}
      {tab === 'attendance' && <Attendance hr={hr} reload={load} />}
      {tab === 'payroll' && <Payroll hr={hr} reload={load} />}
      {tab === 'employees' && <Employees hr={hr} reload={load} />}
      {tab === 'loans' && <Loans hr={hr} reload={load} />}
      {tab === 'leaves' && <Leaves hr={hr} reload={load} />}
      {tab === 'performance' && <Performance hr={hr} />}
      {tab === 'settings' && <HRSettings hr={hr} reload={load} />}
    </>
  );
}

export default function HRPage() {
  return <Guard module="hr"><Suspense><Inner /></Suspense></Guard>;
}
