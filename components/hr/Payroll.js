'use client';
import { useMemo, useState, useEffect } from 'react';
import { rec, openPrint } from '@/lib/client/api';
import { exportTable } from '@/lib/client/excel';
import { useMe } from '@/components/Shell';
import { Btn, Card, Input, Badge, useToast, Stat } from '@/components/ui';
import { computeRow } from '@/lib/shared/payroll';
import { inr } from '@/lib/shared/format';
import { monthLabel } from './common';

const EDIT = ['fullDays', 'halfDays', 'offDays', 'paidLeave', 'overtime', 'penalties', 'reward', 'loanCut', 'advanceCut', 'secureFund'];

export function buildPayroll(hr, ym, overrides = {}) {
  const finals = hr.payroll.filter((p) => p.status === 'final' && p.month < ym).flatMap((p) => p.rows || []);
  return hr.employees.filter((e) => e.active !== false && (!e.joinDate || e.joinDate.slice(0, 7) <= ym)).map((emp) => computeRow({
    emp, ym, settings: hr.settings,
    att: hr.attendance.filter((a) => a.empId === emp.empId && a.date.startsWith(ym)),
    leaves: hr.leaves.filter((l) => l.empId === emp.empId && l.status !== 'Rejected'),
    holidays: hr.holidays, loans: hr.loans.filter((l) => l.empId === emp.empId),
    finalRows: finals.filter((r) => r.empId === emp.empId), override: overrides[emp.empId] || {},
  }));
}

export default function Payroll({ hr, reload }) {
  const toast = useToast();
  const { company, user } = useMe();
  const [ym, setYm] = useState(hr.ym);
  const saved = hr.payroll.find((p) => p.month === ym);
  const [ov, setOv] = useState({});
  const [sel, setSel] = useState(new Set());
  useEffect(() => { setOv(Object.fromEntries((saved?.rows || []).map((r) => [r.empId, r.override || {}]))); setSel(new Set()); }, [ym, saved?.id]);
  const final = saved?.status === 'final';
  const rows = useMemo(() => (final ? saved.rows : buildPayroll(hr, ym, ov)), [hr, ym, ov, final, saved]);
  const tot = rows.reduce((a, r) => ({ gross: a.gross + r.grossEarnings, pay: a.pay + r.toPay, loan: a.loan + r.loanCut + r.advanceCut, ot: a.ot + r.overtime, pen: a.pen + r.penalties }), { gross: 0, pay: 0, loan: 0, ot: 0, pen: 0 });
  const mp = rows.reduce((a, r) => a + (r.MP || 0), 0);
  const noSalary = rows.filter((r) => !r.monthly).length;
  const setCell = (empId, k, v) => setOv((o) => ({ ...o, [empId]: { ...(o[empId] || {}), [k]: v === '' ? '' : Number(v) } }));
  const save = async (status) => {
    if (status === 'final' && !confirm(`Finalize payroll for ${monthLabel(ym)}? Loan cuts will be recorded and the month gets locked.`)) return;
    const data = { month: ym, status, rows, savedBy: user.name, savedAt: new Date().toISOString() };
    if (saved) await rec.update('payroll', saved.id, data); else await rec.create('payroll', data);
    toast(status === 'final' ? 'Payroll finalized' : 'Draft saved', 'ok'); reload();
  };
  const unlock = async () => { if (confirm('Unlock this month for editing?')) { await rec.update('payroll', saved.id, { status: 'draft' }); reload(); } };
  const slips = (list) => openPrint('salary-slip', { company, month: monthLabel(ym), slips: list.map((r) => {
    const emp = hr.employees.find((e) => e.empId === r.empId) || {};
    const year = Number(ym.slice(0, 4)) - (Number(ym.slice(5)) < 4 ? 1 : 0);
    const used = hr.leaves.filter((l) => l.empId === r.empId && l.type !== 'Unpaid' && l.status !== 'Rejected' && l.from >= `${year}-04-01` && l.from <= `${year + 1}-03-31`).reduce((a, l) => a + Number(l.days || 0), 0);
    const quota = Number(emp.leaveQuota ?? hr.settings.leaveQuota ?? 0);
    return { ...r, leaveYear: `${year}-${String(year + 1).slice(2)}`, leaveQuota: quota, leaveUsed: used, leaveBalance: quota - used, lateHours: r.lateHours, otHours: r.otHours };
  }) });
  const C = (r, k, dec = 2) => final || !EDIT.includes(k)
    ? <span>{typeof r[k] === 'number' ? (dec ? inr(r[k], dec) : r[k]) : r[k]}</span>
    : <input className="cell num" style={{ width: k.includes('Days') || k === 'paidLeave' ? 52 : 74, background: ov[r.empId]?.[k] !== undefined && ov[r.empId]?.[k] !== '' ? 'var(--amber-soft)' : undefined }} value={ov[r.empId]?.[k] ?? r[k]} onChange={(e) => setCell(r.empId, k, e.target.value)} />;
  const exportX = () => exportTable(`payroll-${ym}.xlsx`, `Payroll ${ym}`, [
    { key: 'empId', label: 'Employee ID' }, { key: 'name', label: 'Employee Name', width: 28 }, { key: 'department', label: 'Department' }, { key: 'designation', label: 'Designation', width: 18 },
    { key: 'fullDays', label: 'Full Day' }, { key: 'halfDays', label: 'Half Day' }, { key: 'offDays', label: 'Off Days' }, { key: 'paidLeave', label: 'Paid Leave' }, { key: 'paidDays', label: 'Paid Days' }, { key: 'unpaidDays', label: 'Unpaid Days' },
    { key: 'dailyWage', label: 'Daily Wage', num: true }, { key: 'grossWages', label: 'Gross Wages', num: true }, { key: 'overtime', label: 'Overtime', num: true }, { key: 'penalties', label: 'Penalities', num: true },
    { key: 'grossEarnings', label: 'Gross Earnings', num: true }, { label: 'Loan & Advance', num: true, value: (r) => r.loanCut + r.advanceCut }, { key: 'secureFund', label: 'Secure Fund', num: true }, { key: 'toPay', label: 'To Pay', num: true },
  ], rows, `Payroll (${monthLabel(ym)})`);
  return (
    <div className="col gap-l">
      <div className="row wrap">
        <Input type="month" value={ym} onChange={setYm} style={{ width: 170 }} />
        {final ? <Badge tone="green">Finalized · {saved.savedBy}</Badge> : saved ? <Badge tone="amber">Draft saved</Badge> : <Badge>Not saved</Badge>}
        <div className="grow" />
        <Btn icon="download" onClick={exportX}>Export Excel</Btn>
        <Btn icon="print" disabled={!rows.length} onClick={() => slips(sel.size ? rows.filter((r) => sel.has(r.empId)) : rows)}>{sel.size ? `Salary slips (${sel.size})` : 'All salary slips'}</Btn>
        {final ? <Btn onClick={unlock}>Unlock</Btn> : <><Btn onClick={() => save('draft')}>Save draft</Btn><Btn kind="primary" icon="check" onClick={() => save('final')}>Finalize month</Btn></>}
      </div>
      <div className="grid g5">
        <Stat label="Employees" value={rows.length} />
        <Stat label="Gross earnings" value={'₹ ' + inr(tot.gross, 0)} tone="blue" />
        <Stat label="Overtime" value={'₹ ' + inr(tot.ot, 0)} tone="green" />
        <Stat label="Loan & advance cut" value={'₹ ' + inr(tot.loan, 0)} tone="violet" />
        <Stat label="Net to pay" value={'₹ ' + inr(tot.pay, 0)} tone="amber" />
      </div>
      {mp > 0 && !final && <div className="notice red">{mp} missing punch day(s) in this month are counted as <b>{hr.settings.missingPunchAs === 'HD' ? 'half day' : hr.settings.missingPunchAs === 'A' ? 'absent' : 'present'}</b>. Fix them in Attendance for exact pay.</div>}
      {noSalary > 0 && <div className="notice">{noSalary} employee(s) have no monthly salary set — open the Employees tab.</div>}
      <div className="notice small"><b>Penalty (late) logic is BASIC for now:</b> late minutes after shift start + grace × per-hour salary. It is highlighted below and will be finalised later — you can type any amount in the Penalties column.</div>
      <Card title={`Payroll — ${monthLabel(ym)}`} flush>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr>
              <th><input type="checkbox" checked={sel.size === rows.length && rows.length > 0} onChange={(e) => setSel(e.target.checked ? new Set(rows.map((r) => r.empId)) : new Set())} /></th>
              <th>ID</th><th>Employee</th><th className="num">Salary</th><th className="num">Full day</th><th className="num">Half day</th><th className="num">Off</th><th className="num">Paid leave</th><th className="num">Paid days</th><th className="num">Unpaid</th>
              <th className="num">Daily wage</th><th className="num">Gross wages</th><th className="num">OT ₹</th><th className="num" style={{ background: "var(--amber-soft)" }}>Penalties ₹ ⚠</th><th className="num">Reward</th><th className="num">Gross earn.</th><th className="num">Loan cut</th><th className="num">Advance</th><th className="num">Secure fund</th><th className="num">To pay</th><th />
            </tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.empId} className={r.MP ? 'row-red' : ''}>
                <td><input type="checkbox" checked={sel.has(r.empId)} onChange={(e) => { const s = new Set(sel); e.target.checked ? s.add(r.empId) : s.delete(r.empId); setSel(s); }} /></td>
                <td className="mono">{r.empId}</td><td className="nowrap"><b>{r.name}</b><div className="small muted">{r.designation}{r.MP ? <span style={{ color: 'var(--red)' }}> · {r.MP} MP</span> : ''}{r.lateDays ? ` · late ${r.lateDays}×` : ''}</div></td>
                <td className="num">{inr(r.monthly, 0)}</td>
                <td className="num">{C(r, 'fullDays', 0)}</td><td className="num">{C(r, 'halfDays', 0)}</td><td className="num">{C(r, 'offDays', 0)}</td><td className="num">{C(r, 'paidLeave', 0)}</td>
                <td className="num bold">{r.paidDays}</td><td className="num">{r.unpaidDays}</td><td className="num">{inr(r.dailyWage)}</td><td className="num">{inr(r.grossWages)}</td>
                <td className="num">{C(r, 'overtime')}</td><td className="num" style={{ background: 'var(--amber-soft)' }}>{C(r, 'penalties')}</td><td className="num">{C(r, 'reward')}</td>
                <td className="num">{inr(r.grossEarnings)}</td><td className="num">{C(r, 'loanCut')}</td><td className="num">{C(r, 'advanceCut')}</td><td className="num">{C(r, 'secureFund')}</td>
                <td className="num"><b>{inr(r.toPay)}</b></td>
                <td><Btn size="xs" icon="print" title="Salary slip" onClick={() => slips([r])} /></td>
              </tr>
            ))}</tbody>
            <tfoot><tr><td colSpan={11}>Total</td><td className="num">{inr(rows.reduce((a, r) => a + r.grossWages, 0))}</td><td className="num">{inr(tot.ot)}</td><td className="num">{inr(tot.pen)}</td><td /><td className="num">{inr(tot.gross)}</td><td colSpan={3} className="num">{inr(tot.loan)}</td><td className="num">{inr(tot.pay)}</td><td /></tr></tfoot>
          </table>
        </div>
      </Card>
      <div className="small muted">Yellow cells = typed by hand (overrides the automatic value). Values come from Attendance, Leaves, Holidays and Loans & Advances.</div>
    </div>
  );
}
