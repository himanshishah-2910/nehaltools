'use client';
import { useMemo, useState } from 'react';
import { rec, saveSetting } from '@/lib/client/api';
import { readSheets, exportTable } from '@/lib/client/excel';
import { Btn, Card, Check, DataTable, Field, FileDrop, Input, Num, Modal, Select, Badge, useToast, Stat, SearchBox, Seg } from '@/components/ui';
import { parseSalarySheet } from '@/lib/shared/hrimport';
import { DEFAULT_PAYROLL, DAY_NAMES, monthDates, dayName } from '@/lib/shared/payroll';
import { dmy, inr, todayISO, daysBetween } from '@/lib/shared/format';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';

// ---------------- Employees ----------------
const EMP_F = [['empId', 'Employee ID'], ['name', 'Name'], ['department', 'Department'], ['designation', 'Designation'], ['phone', 'Mobile'], ['joinDate', 'Joining date', 'date'],
  ['monthly', 'Monthly salary ₹', 'num'], ['shiftStart', 'Shift start (HH:MM)'], ['weeklyOff', 'Weekly off', 'day'], ['leaveQuota', 'Paid leave / year', 'num'], ['secureFundMonthly', 'Secure fund / month ₹', 'num'], ['sfOpening', 'Secure fund opening ₹', 'num'], ['bank', 'Bank A/c (for salary)']];

export function Employees({ hr, reload }) {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null);
  const [show, setShow] = useState('active');
  const rows = hr.employees.filter((e) => (show === 'all' || (show === 'active' ? e.active !== false : e.active === false)) && (!q || `${e.name} ${e.empId} ${e.department}`.toLowerCase().includes(q.toLowerCase())));
  const importSalary = async ([f]) => {
    if (!f) return;
    try {
      const sheets = await readSheets(f);
      const list = Object.values(sheets).flatMap(parseSalarySheet);
      if (!list.length) return toast('No salary rows found (need Employee ID and Daily Wage columns)', 'err');
      const r = await rec.bulk('employees', list, { upsertKey: 'empId' });
      toast(`Employees: ${r.inserted} added, ${r.updated} updated with salary`, 'ok'); reload();
    } catch (e) { toast(e.message, 'err'); }
  };
  const save = async () => {
    if (!edit.empId || !edit.name) return toast('Employee ID and name are required', 'err');
    if (edit.id) await rec.update('employees', edit.id, edit); else await rec.create('employees', { active: true, ...edit });
    toast('Saved', 'ok'); setEdit(null); reload();
  };
  return (
    <div className="col gap-l">
      <FileDrop accept=".xls,.xlsx" onFiles={importSalary} title="Import employees & salary from the Salary Calculation sheet" sub="Monthly salary = Daily wage × 30. Employees with 0 off days are set as 'weekly off not paid'." />
      <Card title={<Seg value={show} onChange={setShow} options={[{ value: 'active', label: 'Active' }, { value: 'left', label: 'Left' }, { value: 'all', label: 'All' }]} />} actions={<div className="row"><SearchBox value={q} onChange={setQ} style={{ width: 220 }} /><Btn size="sm" icon="download" onClick={() => exportTable('employees.xlsx', 'Employees', EMP_F.map(([k, l]) => ({ key: k, label: l, width: k === 'name' ? 28 : 14 })), rows)}>Export</Btn><Btn size="sm" kind="primary" icon="plus" onClick={() => setEdit({ weeklyOff: hr.settings.weeklyOff, paidWeeklyOff: true, active: true })}>Add employee</Btn></div>} flush>
        <DataTable rows={rows} onRowClick={setEdit} initialSort={{ key: 'name', dir: 'asc' }} columns={[
          { key: 'empId', label: 'ID', render: (e) => <span className="mono">{e.empId}</span>, sortValue: (e) => Number(e.empId) || 0 },
          { key: 'name', label: 'Name', render: (e) => <b>{e.name}</b> }, { key: 'department', label: 'Department' }, { key: 'designation', label: 'Designation' },
          { key: 'monthly', label: 'Salary ₹', num: true, render: (e) => (e.monthly ? inr(e.monthly, 0) : <Badge tone="red">not set</Badge>) },
          { key: 'shiftStart', label: 'Shift', render: (e) => e.shiftStart || hr.settings.shiftStart },
          { key: 'paidWeeklyOff', label: 'Weekly off paid', render: (e) => (e.paidWeeklyOff === false ? <Badge>No</Badge> : <Badge tone="green">Yes</Badge>) },
          { key: 'active', label: 'Status', render: (e) => (e.active === false ? <Badge>Left</Badge> : <Badge tone="green">Active</Badge>) },
        ]} />
      </Card>
      {edit && (
        <Modal size="wide" title={edit.id ? edit.name : 'New employee'} onClose={() => setEdit(null)} footer={<>{edit.id && <Btn kind="danger" icon="trash" onClick={async () => { if (confirm('Delete employee? (Use "Left" instead to keep history)')) { await rec.remove('employees', edit.id); setEdit(null); reload(); } }}>Delete</Btn>}<div className="grow" /><Btn onClick={() => setEdit(null)}>Cancel</Btn><Btn kind="primary" onClick={save}>Save</Btn></>}>
          <div className="grid g3">
            {EMP_F.map(([k, l, t]) => (
              <Field key={k} label={l}>
                {t === 'num' ? <Num value={edit[k]} onChange={(v) => setEdit({ ...edit, [k]: v })} /> : t === 'date' ? <Input type="date" value={edit[k]} onChange={(v) => setEdit({ ...edit, [k]: v })} /> : t === 'day' ? <Select value={edit[k] || hr.settings.weeklyOff} onChange={(v) => setEdit({ ...edit, [k]: v })} options={DAY_NAMES} /> : <Input value={edit[k]} onChange={(v) => setEdit({ ...edit, [k]: v })} placeholder={k === 'shiftStart' ? hr.settings.shiftStart : ''} />}
              </Field>
            ))}
          </div>
          <div className="row mt gap-l"><Check label="Weekly off is paid" checked={edit.paidWeeklyOff !== false} onChange={(v) => setEdit({ ...edit, paidWeeklyOff: v })} /><Check label="Active (working)" checked={edit.active !== false} onChange={(v) => setEdit({ ...edit, active: v })} /></div>
          {edit.monthly > 0 && <div className="small muted mt">Per day ₹ {inr(edit.monthly / 30)} · per hour ₹ {inr(edit.monthly / 30 / (hr.settings.shiftHours || 9.5))}</div>}
        </Modal>
      )}
    </div>
  );
}

// ---------------- Loans & advances ----------------
export function Loans({ hr, reload }) {
  const toast = useToast();
  const [edit, setEdit] = useState(null);
  const cuts = useMemo(() => {
    const m = {};
    for (const p of hr.payroll.filter((x) => x.status === 'final')) for (const r of p.rows || []) for (const [id, c] of Object.entries(r.loanCuts || {})) m[id] = (m[id] || 0) + Number(c);
    return m;
  }, [hr.payroll]);
  const rows = hr.loans.map((l) => ({ ...l, repaid: cuts[l.id] || 0, pending: Math.max(0, Number(l.amount || 0) - (cuts[l.id] || 0)) }));
  const emps = hr.employees.filter((e) => e.active !== false);
  const save = async () => {
    const emp = hr.employees.find((e) => e.empId === edit.empId);
    if (!emp || !Number(edit.amount)) return toast('Select employee and amount', 'err');
    const d = { ...edit, name: emp.name, amount: Number(edit.amount), monthlyCut: Number(edit.monthlyCut || 0) };
    if (edit.id) await rec.update('loans', edit.id, d); else await rec.create('loans', d);
    toast('Saved', 'ok'); setEdit(null); reload();
  };
  return (
    <div className="col gap-l">
      <div className="grid g3">
        <Stat label="Total given" value={'₹ ' + inr(rows.reduce((a, r) => a + Number(r.amount || 0), 0), 0)} />
        <Stat label="Recovered (finalized payrolls)" value={'₹ ' + inr(rows.reduce((a, r) => a + r.repaid, 0), 0)} tone="green" />
        <Stat label="Pending" value={'₹ ' + inr(rows.reduce((a, r) => a + r.pending, 0), 0)} tone="red" />
      </div>
      <Card title="Loans & advances" actions={<Btn size="sm" kind="primary" icon="plus" onClick={() => setEdit({ date: todayISO(), type: 'Loan' })}>Give loan / advance</Btn>} flush>
        <DataTable rows={rows} onRowClick={setEdit} initialSort={{ key: 'date', dir: 'desc' }} columns={[
          { key: 'date', label: 'Date', render: (r) => dmy(r.date) }, { key: 'name', label: 'Employee', render: (r) => <b>{r.name}</b> },
          { key: 'type', label: 'Type', render: (r) => <Badge tone={r.type === 'Loan' ? 'violet' : 'blue'}>{r.type}</Badge> },
          { key: 'amount', label: 'Amount ₹', num: true, render: (r) => inr(r.amount, 0) }, { key: 'monthlyCut', label: 'Monthly cut ₹', num: true, render: (r) => (r.monthlyCut ? inr(r.monthlyCut, 0) : r.type === 'Loan' ? '—' : 'full next salary') },
          { key: 'repaid', label: 'Recovered ₹', num: true, render: (r) => inr(r.repaid, 0) }, { key: 'pending', label: 'Pending ₹', num: true, render: (r) => <b>{inr(r.pending, 0)}</b> }, { key: 'note', label: 'Note' },
        ]} />
      </Card>
      {edit && (
        <Modal title={edit.id ? 'Edit' : 'New loan / advance'} onClose={() => setEdit(null)} footer={<>{edit.id && <Btn kind="danger" onClick={async () => { await rec.remove('loans', edit.id); setEdit(null); reload(); }}>Delete</Btn>}<div className="grow" /><Btn kind="primary" onClick={save}>Save</Btn></>}>
          <div className="grid g2">
            <Field label="Employee"><Select value={edit.empId} onChange={(v) => setEdit({ ...edit, empId: v })} placeholder="Select…" options={emps.map((e) => ({ value: e.empId, label: `${e.name} (#${e.empId})` }))} /></Field>
            <Field label="Type"><Select value={edit.type} onChange={(v) => setEdit({ ...edit, type: v })} options={['Loan', 'Advance', 'Other advance']} /></Field>
            <Field label="Date"><Input type="date" value={edit.date} onChange={(v) => setEdit({ ...edit, date: v })} /></Field>
            <Field label="Amount ₹"><Num value={edit.amount} onChange={(v) => setEdit({ ...edit, amount: v })} /></Field>
            <Field label="Cut per month ₹" hint="(advance: blank = cut fully in next salary)"><Num value={edit.monthlyCut} onChange={(v) => setEdit({ ...edit, monthlyCut: v })} /></Field>
            <Field label="Note"><Input value={edit.note} onChange={(v) => setEdit({ ...edit, note: v })} /></Field>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ---------------- Leaves & holidays ----------------
export function Leaves({ hr, reload }) {
  const toast = useToast();
  const [edit, setEdit] = useState(null);
  const [hol, setHol] = useState({ date: '', name: '' });
  const fyStart = (() => { const d = todayISO(); const y = Number(d.slice(0, 4)) - (Number(d.slice(5, 7)) < 4 ? 1 : 0); return `${y}-04-01`; })();
  const balance = hr.employees.filter((e) => e.active !== false).map((e) => {
    const used = hr.leaves.filter((l) => l.empId === e.empId && l.type !== 'Unpaid' && l.status !== 'Rejected' && l.from >= fyStart).reduce((a, l) => a + Number(l.days || 0), 0);
    const unpaid = hr.leaves.filter((l) => l.empId === e.empId && l.type === 'Unpaid' && l.from >= fyStart).reduce((a, l) => a + Number(l.days || 0), 0);
    const quota = Number(e.leaveQuota ?? hr.settings.leaveQuota ?? 0);
    return { id: e.empId, empId: e.empId, name: e.name, quota, used, unpaid, left: quota - used };
  });
  const save = async () => {
    const emp = hr.employees.find((e) => e.empId === edit.empId);
    if (!emp || !edit.from) return toast('Select employee and date', 'err');
    const days = edit.type === 'Half day' ? 0.5 : daysBetween(edit.from, edit.to || edit.from) + 1;
    const d = { ...edit, name: emp.name, to: edit.to || edit.from, days, status: edit.status || 'Approved' };
    if (edit.id) await rec.update('leaves', edit.id, d); else await rec.create('leaves', d);
    toast('Leave saved', 'ok'); setEdit(null); reload();
  };
  return (
    <div className="col gap-l">
      <div className="grid" style={{ gridTemplateColumns: '1.4fr 1fr' }}>
        <Card title="Leave records" actions={<Btn size="sm" kind="primary" icon="plus" onClick={() => setEdit({ from: todayISO(), type: 'Paid', status: 'Approved' })}>Add leave</Btn>} flush>
          <DataTable rows={hr.leaves} onRowClick={setEdit} initialSort={{ key: 'from', dir: 'desc' }} columns={[
            { key: 'name', label: 'Employee', render: (l) => <b>{l.name}</b> }, { key: 'from', label: 'From', render: (l) => dmy(l.from) }, { key: 'to', label: 'To', render: (l) => dmy(l.to) },
            { key: 'days', label: 'Days', num: true }, { key: 'type', label: 'Type', render: (l) => <Badge tone={l.type === 'Unpaid' ? 'red' : 'violet'}>{l.type}</Badge> },
            { key: 'status', label: 'Status', render: (l) => <Badge tone={l.status === 'Approved' ? 'green' : l.status === 'Rejected' ? 'red' : 'amber'}>{l.status}</Badge> }, { key: 'reason', label: 'Reason' },
          ]} />
        </Card>
        <Card title={`Leave balance (year from ${dmy(fyStart)})`} flush>
          <DataTable rows={balance} pageSize={40} columns={[{ key: 'name', label: 'Employee' }, { key: 'quota', label: 'Allowed', num: true }, { key: 'used', label: 'Used', num: true }, { key: 'unpaid', label: 'Unpaid', num: true }, { key: 'left', label: 'Pending', num: true, render: (b) => <b style={{ color: b.left < 0 ? 'var(--red)' : undefined }}>{b.left}</b> }]} />
        </Card>
      </div>
      <Card title="Holidays (paid, not counted as absent)">
        <div className="row mb"><Input type="date" value={hol.date} onChange={(v) => setHol({ ...hol, date: v })} style={{ width: 170 }} /><Input value={hol.name} onChange={(v) => setHol({ ...hol, name: v })} placeholder="e.g. Diwali" /><Btn kind="primary" onClick={async () => { if (!hol.date) return; await rec.create('holidays', hol); setHol({ date: '', name: '' }); reload(); }}>Add holiday</Btn></div>
        <div className="row wrap">{[...hr.holidays].sort((a, b) => a.date.localeCompare(b.date)).map((h) => <Badge key={h.id} tone="blue">{dmy(h.date)} · {h.name} <span style={{ cursor: 'pointer', marginLeft: 4 }} onClick={async () => { await rec.remove('holidays', h.id); reload(); }}>✕</span></Badge>)}</div>
      </Card>
      {edit && (
        <Modal title={edit.id ? 'Edit leave' : 'Add leave'} onClose={() => setEdit(null)} footer={<>{edit.id && <Btn kind="danger" onClick={async () => { await rec.remove('leaves', edit.id); setEdit(null); reload(); }}>Delete</Btn>}<div className="grow" /><Btn kind="primary" onClick={save}>Save</Btn></>}>
          <div className="grid g2">
            <Field label="Employee"><Select value={edit.empId} onChange={(v) => setEdit({ ...edit, empId: v })} placeholder="Select…" options={hr.employees.filter((e) => e.active !== false).map((e) => ({ value: e.empId, label: `${e.name} (#${e.empId})` }))} /></Field>
            <Field label="Type"><Select value={edit.type} onChange={(v) => setEdit({ ...edit, type: v })} options={['Paid', 'Unpaid', 'Half day', 'Sick']} /></Field>
            <Field label="From"><Input type="date" value={edit.from} onChange={(v) => setEdit({ ...edit, from: v })} /></Field>
            <Field label="To"><Input type="date" value={edit.to} onChange={(v) => setEdit({ ...edit, to: v })} /></Field>
            <Field label="Status"><Select value={edit.status} onChange={(v) => setEdit({ ...edit, status: v })} options={['Approved', 'Pending', 'Rejected']} /></Field>
            <Field label="Reason"><Input value={edit.reason} onChange={(v) => setEdit({ ...edit, reason: v })} /></Field>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ---------------- Settings ----------------
export function HRSettings({ hr, reload }) {
  const toast = useToast();
  const [s, setS] = useState({ ...DEFAULT_PAYROLL, ...hr.settings });
  const F = (k, l, t = 'num', hint) => <Field label={l} hint={hint}>{t === 'num' ? <Num value={s[k]} onChange={(v) => setS({ ...s, [k]: v })} /> : <Input value={s[k]} onChange={(v) => setS({ ...s, [k]: v })} />}</Field>;
  return (
    <Card title="Attendance & payroll rules" actions={<Btn kind="primary" onClick={async () => { await saveSetting('payroll', s); toast('Saved', 'ok'); reload(); }}>Save</Btn>}>
      <div className="grid g4">
        {F('shiftStart', 'Shift start (HH:MM)', 'text')}
        {F('shiftHours', 'Shift hours / day', 'num', '(per-hour salary = per-day ÷ this)')}
        {F('fullDayHours', 'Min hours for full day')}
        {F('halfDayHours', 'Min hours for half day')}
        {F('graceMin', 'Late grace (minutes)')}
        {F('otMinMinutes', 'OT counts after (minutes extra)')}
        {F('otMultiplier', 'OT rate × per-hour salary')}
        {F('leaveQuota', 'Paid leave per year (default)')}
        <Field label="Weekly off"><Select value={s.weeklyOff} onChange={(v) => setS({ ...s, weeklyOff: v })} options={DAY_NAMES} /></Field>
        <Field label="Days in month for salary"><Select value={s.monthDays} onChange={(v) => setS({ ...s, monthDays: v })} options={[{ value: 'calendar', label: 'Calendar days (28–31)' }, { value: '30', label: 'Always 30' }]} /></Field>
        <Field label="Missing punch counted as"><Select value={s.missingPunchAs} onChange={(v) => setS({ ...s, missingPunchAs: v })} options={[{ value: 'P', label: 'Present (until fixed)' }, { value: 'HD', label: 'Half day' }, { value: 'A', label: 'Absent' }]} /></Field>
      </div>
      <div className="hl mt" style={{ padding: 14 }}>
        <div className="row mb"><Badge tone="amber">BASIC – to be finalised</Badge><b>Penalty logic</b></div>
        <div className="grid g3">
          <Field label="Penalty type"><Select value={s.penaltyMode} onChange={(v) => setS({ ...s, penaltyMode: v })} options={[{ value: 'late-minutes', label: 'Late minutes × per-hour salary' }]} /></Field>
          {F('penaltyMultiplier', 'Penalty multiplier')}
        </div>
        <div className="small muted mt-s">Today: late minutes after (shift start + grace) are added up for the month and cut at per-hour salary × multiplier. Penalties can also be typed by hand in Payroll. Send the final rules and this will be updated.</div>
      </div>
    </Card>
  );
}

// ---------------- Performance & reports ----------------
export function Performance({ hr }) {
  const [ym, setYm] = useState(hr.ym);
  const dates = monthDates(ym).filter((d) => d <= todayISO());
  const hol = new Set(hr.holidays.map((h) => h.date));
  const rows = hr.employees.filter((e) => e.active !== false).map((e) => {
    const att = hr.attendance.filter((a) => a.empId === e.empId && a.date.startsWith(ym));
    const work = dates.filter((d) => dayName(d) !== (e.weeklyOff || hr.settings.weeklyOff) && !hol.has(d) && (!e.joinDate || d >= e.joinDate));
    const st = (s) => att.filter((a) => a.status === s).length;
    const present = st('P') + st('MP') + st('HD') * 0.5;
    const leave = hr.leaves.filter((l) => l.empId === e.empId && l.status !== 'Rejected').reduce((a, l) => a + work.filter((d) => d >= l.from && d <= (l.to || l.from)).length, 0);
    const absent = Math.max(0, work.length - present - leave);
    const late = att.filter((a) => a.lateMin > 0);
    const attPct = work.length ? Math.min(100, (present / work.length) * 100) : 0;
    const punct = present ? Math.max(0, 100 - (late.length / Math.max(1, present)) * 100) : 0;
    const ot = att.reduce((a, x) => a + Number(x.otHours || 0), 0);
    const score = Math.round(attPct * 0.6 + punct * 0.3 + Math.min(10, ot));
    return { id: e.empId, name: e.name, department: e.department, work: work.length, present, absent: +absent.toFixed(1), leave, late: late.length, lateMin: late.reduce((a, x) => a + Number(x.lateMin), 0), mp: st('MP'), ot: +ot.toFixed(1), attPct: +attPct.toFixed(1), punct: +punct.toFixed(1), score };
  });
  const dept = Object.values(rows.reduce((m, r) => { const k = r.department || '—'; m[k] = m[k] || { dept: k, n: 0, att: 0 }; m[k].n++; m[k].att += r.attPct; return m; }, {})).map((d) => ({ dept: d.dept, 'Attendance %': +(d.att / d.n).toFixed(1) }));
  const avg = rows.length ? rows.reduce((a, r) => a + r.attPct, 0) / rows.length : 0;
  return (
    <div className="col gap-l">
      <div className="row"><Input type="month" value={ym} onChange={setYm} style={{ width: 170 }} /><div className="grow" />
        <Btn icon="download" onClick={() => exportTable(`performance-${ym}.xlsx`, 'Performance', [{ key: 'id', label: 'Emp ID' }, { key: 'name', label: 'Name', width: 26 }, { key: 'department', label: 'Department' }, { key: 'work', label: 'Working days' }, { key: 'present', label: 'Present' }, { key: 'absent', label: 'Absent' }, { key: 'leave', label: 'Leave' }, { key: 'late', label: 'Late days' }, { key: 'lateMin', label: 'Late minutes' }, { key: 'mp', label: 'Missing punch' }, { key: 'ot', label: 'OT hours' }, { key: 'attPct', label: 'Attendance %' }, { key: 'punct', label: 'Punctuality %' }, { key: 'score', label: 'Score' }], rows)}>Export report</Btn></div>
      <div className="grid g4">
        <Stat label="Average attendance" value={avg.toFixed(1) + '%'} tone="green" />
        <Stat label="Late arrivals" value={rows.reduce((a, r) => a + r.late, 0)} sub="days in month" tone="amber" />
        <Stat label="Absent days" value={rows.reduce((a, r) => a + r.absent, 0).toFixed(1)} tone="red" />
        <Stat label="Overtime hours" value={rows.reduce((a, r) => a + r.ot, 0).toFixed(1)} tone="blue" />
      </div>
      <div className="grid" style={{ gridTemplateColumns: '1.6fr 1fr' }}>
        <Card title="Employee performance (attendance based)" flush>
          <DataTable rows={rows} initialSort={{ key: 'score', dir: 'desc' }} columns={[
            { key: 'name', label: 'Employee', render: (r) => <div><b>{r.name}</b><div className="small muted">{r.department}</div></div> },
            { key: 'present', label: 'Present', num: true, render: (r) => `${r.present}/${r.work}` }, { key: 'absent', label: 'Absent', num: true }, { key: 'leave', label: 'Leave', num: true },
            { key: 'late', label: 'Late', num: true, render: (r) => (r.late ? `${r.late}× (${r.lateMin}m)` : '0') }, { key: 'mp', label: 'MP', num: true }, { key: 'ot', label: 'OT h', num: true },
            { key: 'attPct', label: 'Attendance', render: (r) => <div className="row gap-s"><div className="bar" style={{ width: 70 }}><i style={{ width: r.attPct + '%', background: r.attPct >= 90 ? 'var(--green)' : r.attPct >= 75 ? 'var(--amber)' : 'var(--red)' }} /></div><span className="small">{r.attPct}%</span></div> },
            { key: 'score', label: 'Score', num: true, render: (r) => <Badge tone={r.score >= 85 ? 'green' : r.score >= 65 ? 'amber' : 'red'}>{r.score}</Badge> },
          ]} />
        </Card>
        <Card title="Attendance % by department">
          <div style={{ height: 260 }}>
            <ResponsiveContainer><BarChart data={dept}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="dept" fontSize={11} /><YAxis domain={[0, 100]} fontSize={11} /><Tooltip /><Bar dataKey="Attendance %" fill="#1d4e89" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer>
          </div>
          <div className="small muted mt-s">Score = 60% attendance + 30% punctuality + up to 10 for overtime. Rules can be changed when you finalise the performance criteria.</div>
        </Card>
      </div>
    </div>
  );
}
