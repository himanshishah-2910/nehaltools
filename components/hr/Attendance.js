'use client';
import { useMemo, useState } from 'react';
import { rec } from '@/lib/client/api';
import { readSheets, exportTable } from '@/lib/client/excel';
import { Btn, Card, Field, FileDrop, Input, Modal, Select, Badge, useToast, Stat, Check } from '@/components/ui';
import { parseBiometric } from '@/lib/shared/hrimport';
import { evalPunch, minToTime, timeToMin, monthDates, dayName } from '@/lib/shared/payroll';
import { dmy } from '@/lib/shared/format';
import { STATUS } from './common';

export default function Attendance({ hr, reload }) {
  const toast = useToast();
  const { employees, attendance, settings, holidays, leaves } = hr;
  const [ym, setYm] = useState(hr.ym);
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState(null);
  const [onlyIssues, setOnlyIssues] = useState(false);
  const dates = monthDates(ym);
  const amap = useMemo(() => new Map(attendance.map((a) => [a.empId + '|' + a.date, a])), [attendance]);
  const hol = new Set(holidays.map((h) => h.date));
  const emps = employees.filter((e) => e.active !== false);
  const cellStatus = (e, d) => {
    const a = amap.get(e.empId + '|' + d);
    if (a && a.status !== 'A') return a;
    if (leaves.some((l) => l.empId === e.empId && l.status !== 'Rejected' && d >= l.from && d <= (l.to || l.from) && l.type !== 'Unpaid')) return { status: 'L' };
    if (hol.has(d)) return { status: 'H' };
    if (dayName(d) === (e.weeklyOff || settings.weeklyOff)) return { status: 'WO' };
    return a || (d <= new Date().toISOString().slice(0, 10) ? { status: 'A' } : null);
  };
  const monthAtt = attendance.filter((a) => a.date.startsWith(ym));
  const missing = monthAtt.filter((a) => a.status === 'MP');
  const upload = async ([f]) => {
    if (!f) return;
    setBusy(true);
    try {
      const sheets = await readSheets(f);
      const empMap = new Map(employees.map((e) => [e.empId, e]));
      let n = 0, newEmp = 0;
      for (const rows of Object.values(sheets)) {
        const { employees: es, attendance: at } = parseBiometric(rows, settings, empMap);
        const fresh = es.filter((e) => !empMap.has(e.empId)).map((e) => ({ ...e, active: true, monthly: 0 }));
        if (fresh.length) { await rec.bulk('employees', fresh, { upsertKey: 'empId' }); newEmp += fresh.length; }
        // keep manual corrections: skip records that were edited by hand
        const manualKeys = new Set(attendance.filter((a) => a.manual).map((a) => a.key));
        const list = at.filter((a) => !manualKeys.has(a.key));
        if (list.length) await rec.bulk('attendance', list, { upsertKey: 'key' });
        n += list.length;
        if (at[0]) setYm(at[0].date.slice(0, 7));
      }
      toast(`${n} punch records imported${newEmp ? `, ${newEmp} new employees added (set their salary in Employees)` : ''}`, 'ok');
      reload();
    } catch (e) { toast(e.message, 'err'); }
    setBusy(false);
  };
  const saveEdit = async () => {
    const inMin = timeToMin(edit.inT), outMin = timeToMin(edit.outT);
    const emp = employees.find((e) => e.empId === edit.empId);
    let ev = evalPunch(inMin, outMin, settings, emp?.shiftStart);
    if (edit.forceStatus) ev = { ...ev, status: edit.forceStatus };
    const data = { key: edit.empId + '|' + edit.date, empId: edit.empId, name: emp?.name, date: edit.date, inMin, outMin, ...ev, manual: true, note: edit.note || '', editedAt: new Date().toISOString() };
    if (edit.id) await rec.update('attendance', edit.id, data); else await rec.create('attendance', data);
    toast('Attendance updated', 'ok'); setEdit(null); reload();
  };
  const openCell = (e, d) => {
    const a = amap.get(e.empId + '|' + d);
    setEdit({ id: a?.id, empId: e.empId, name: e.name, date: d, inT: minToTime(a?.inMin), outT: minToTime(a?.outMin), forceStatus: '', note: a?.note || '', cur: a });
  };
  const rows = onlyIssues ? emps.filter((e) => dates.some((d) => amap.get(e.empId + '|' + d)?.status === 'MP')) : emps;
  return (
    <div className="col gap-l">
      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <FileDrop accept=".xls,.xlsx,.csv" onFiles={upload} busy={busy} title="Upload biometric dump (Excel)" sub="Employee ID, Name, Department, Designation, Date, Punch In, Punch Out… — re-upload anytime; hand-corrected days are kept." />
        <div className="grid g2">
          <Stat label="Punch records this month" value={monthAtt.length} />
          <Stat label="Missing punches" value={missing.length} sub="Red cells — click to fix" tone="red" onClick={() => setOnlyIssues(true)} />
        </div>
      </div>
      {missing.length > 0 && <div className="notice red row"><b>{missing.length} missing punch(es)</b> in {ym}. Click a red cell to enter the time manually.<div className="grow" /><Check label="Show only employees with missing punch" checked={onlyIssues} onChange={setOnlyIssues} /></div>}
      <Card title={<div className="row"><h3>Attendance register</h3><Input type="month" value={ym} onChange={setYm} style={{ width: 160 }} /></div>} actions={
        <div className="row wrap small" style={{ gap: 6 }}>{Object.entries(STATUS).map(([k, v]) => <span key={k} className="row gap-s"><span className={'ac ' + k}>{k}</span>{v.label}</span>)}
          <Btn size="sm" icon="download" onClick={() => exportTable(`attendance-${ym}.xlsx`, 'Attendance', [{ key: 'empId', label: 'Emp ID' }, { key: 'name', label: 'Name', width: 26 }, ...dates.map((d) => ({ label: d.slice(8), width: 5, value: (e) => cellStatus(e, d)?.status || '' }))], emps)}>Export</Btn></div>} flush>
        <div className="tbl-wrap">
          <table className="tbl att">
            <thead><tr><th style={{ textAlign: 'left' }}>Employee</th>{dates.map((d) => <th key={d} style={{ color: dayName(d) === settings.weeklyOff ? 'var(--blue)' : undefined }}>{d.slice(8)}<div style={{ fontSize: 9 }}>{dayName(d).slice(0, 2)}</div></th>)}<th>P</th><th>HD</th><th>MP</th><th>A</th></tr></thead>
            <tbody>
              {rows.map((e) => {
                const cnt = { P: 0, HD: 0, MP: 0, A: 0 };
                return (
                  <tr key={e.empId}>
                    <td className="name"><b>{e.name}</b><div className="muted" style={{ fontSize: 10.5 }}>#{e.empId} · {e.department}</div></td>
                    {dates.map((d) => {
                      const a = cellStatus(e, d);
                      if (a && cnt[a.status] !== undefined) cnt[a.status]++;
                      return <td key={d}>{a ? <span className={'ac ' + a.status + (a.manual ? ' man' : '')} title={`${dmy(d)} ${STATUS[a.status]?.label || ''} ${a.inMin != null ? minToTime(a.inMin) : ''}–${a.outMin != null ? minToTime(a.outMin) : ''}${a.lateMin ? ` · late ${a.lateMin}m` : ''}${a.manual ? ' · edited' : ''}`} onClick={() => openCell(e, d)}>{a.status}</span> : <span className="ac" style={{ background: '#fafbfc' }} onClick={() => openCell(e, d)}>·</span>}</td>;
                    })}
                    <td className="bold">{cnt.P}</td><td>{cnt.HD}</td><td style={{ color: cnt.MP ? 'var(--red)' : undefined, fontWeight: 700 }}>{cnt.MP}</td><td>{cnt.A}</td>
                  </tr>
                );
              })}
              {!rows.length && <tr><td colSpan={dates.length + 5}><div className="empty">No employees yet — upload the biometric dump or add employees.</div></td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
      {edit && (
        <Modal title={`${edit.name} — ${dmy(edit.date)} (${dayName(edit.date)})`} onClose={() => setEdit(null)} footer={<>{edit.id && <Btn kind="danger" onClick={async () => { await rec.remove('attendance', edit.id); setEdit(null); reload(); }}>Remove record</Btn>}<div className="grow" /><Btn onClick={() => setEdit(null)}>Cancel</Btn><Btn kind="primary" onClick={saveEdit}>Save (manual entry)</Btn></>}>
          {edit.cur?.status === 'MP' && <div className="notice red mb">Missing punch: only one punch found in the biometric dump.</div>}
          <div className="grid g2">
            <Field label="Punch in"><Input type="time" value={edit.inT} onChange={(v) => setEdit({ ...edit, inT: v })} /></Field>
            <Field label="Punch out"><Input type="time" value={edit.outT} onChange={(v) => setEdit({ ...edit, outT: v })} /></Field>
            <Field label="Set status manually" hint="(optional)"><Select value={edit.forceStatus} onChange={(v) => setEdit({ ...edit, forceStatus: v })} placeholder="Auto from times" options={Object.entries(STATUS).map(([k, v]) => ({ value: k, label: `${k} – ${v.label}` }))} /></Field>
            <Field label="Note"><Input value={edit.note} onChange={(v) => setEdit({ ...edit, note: v })} placeholder="e.g. forgot to punch out, confirmed by supervisor" /></Field>
          </div>
          {(() => { const ev = evalPunch(timeToMin(edit.inT), timeToMin(edit.outT), settings); return <div className="small muted mt">Auto result: <Badge tone={STATUS[ev.status]?.tone}>{STATUS[ev.status]?.label}</Badge> · {ev.hours} h · late {ev.lateMin} min · OT {ev.otHours} h</div>; })()}
        </Modal>
      )}
    </div>
  );
}
