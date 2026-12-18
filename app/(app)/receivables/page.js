'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Guard, useMe } from '@/components/Shell';
import { api, rec, getSettings, saveSetting } from '@/lib/client/api';
import { readSheets, exportTable } from '@/lib/client/excel';
import { loadTemplates } from '@/lib/client/templates';
import { Btn, Card, Check, DataTable, Field, FileDrop, Input, Num, Modal, Select, Stat, Tabs, Badge, Textarea, SearchBox, Seg, useToast, Spinner } from '@/components/ui';
import { DEFAULT_RECV, billStatus, partySummary, buildReminder } from '@/lib/shared/receivables';
import { dmy, inr, inr0, norm, todayISO } from '@/lib/shared/format';
import { parseReceivableReport } from '@/lib/shared/imports';

const STATE = { overdue: ['red', 'Overdue'], 'due-soon': ['amber', 'Due soon'], ok: ['green', 'Not due'], clear: ['', 'Clear'], paid: ['', 'Paid'] };

function useData() {
  const [d, setD] = useState(null);
  const load = async () => {
    const [parties, bills, clients, s, logs] = await Promise.all([rec.list('recv_parties'), rec.list('recv_bills'), rec.list('clients').catch(() => []), getSettings(), rec.list('recv_logs', {}, 'desc')]);
    const settings = { ...DEFAULT_RECV, ...(s.receivables || {}) };
    const cmap = new Map(clients.map((c) => [norm(c.name), c]));
    const enriched = parties.map((p) => {
      const c = cmap.get(norm(p.name));
      const eff = { ...p, creditDays: p.creditDays ?? (c?.creditDays || null), email: p.email || c?.email || '', contact: p.contact || c?.contact || '' };
      const pb = bills.filter((b) => b.party === p.name);
      return { ...eff, bills: pb, sum: partySummary(eff, pb, settings) };
    });
    setD({ parties: enriched, bills, settings, company: s.company || {}, logs });
  };
  useEffect(() => { load(); }, []);
  return [d, load];
}

function SendModal({ parties, data, onClose, onSent }) {
  const toast = useToast();
  const { user } = useMe();
  const [tpls, setTpls] = useState([]);
  const [tplId, setTplId] = useState('');
  const [idx, setIdx] = useState(0);
  const [over, setOver] = useState({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState({});
  useEffect(() => { loadTemplates('receivables').then((t) => { setTpls(t); }); }, []);
  const p = parties[idx];
  const autoTpl = (pp) => tpls.find((t) => t.key === (pp.sum.nOver ? 'recv-overdue' : 'recv-soon')) || tpls[0];
  const tpl = tpls.find((t) => String(t.id) === tplId) || (p && autoTpl(p));
  const mailFor = (pp, t) => {
    const o = over[pp.name] || {};
    const m = buildReminder({ subject: o.subject ?? t.subject, body: o.body ?? t.body }, pp, pp.bills, data.settings, data.company);
    return { ...m, to: o.to ?? pp.email, cc: o.cc ?? [pp.cc, data.settings.cc].filter(Boolean).join(',') };
  };
  if (!tpls.length || !p) return <Modal title="Send reminders" onClose={onClose}><Spinner /></Modal>;
  const m = mailFor(p, tpl);
  const setO = (k, v) => setOver({ ...over, [p.name]: { ...(over[p.name] || {}), [k]: v } });
  const sendOne = async (pp) => {
    const t = tplId ? tpl : autoTpl(pp);
    const mm = mailFor(pp, t);
    if (!mm.to) throw new Error(pp.name + ': no email address');
    await api('/api/mail/send', { method: 'POST', body: { to: mm.to, cc: mm.cc || undefined, subject: mm.subject, html: mm.html, text: mm.text } });
    await rec.update('recv_parties', pp.id, { lastReminder: new Date().toISOString(), email: pp.email || mm.to });
    await rec.create('recv_logs', { party: pp.name, to: mm.to, subject: mm.subject, amount: pp.sum.total, template: t.name, at: new Date().toISOString(), by: user.name });
  };
  const send = async (all) => {
    setBusy(true);
    const list = all ? parties : [p];
    let ok = 0;
    for (const pp of list) {
      if (done[pp.name]) continue;
      try { await sendOne(pp); ok++; setDone((d) => ({ ...d, [pp.name]: true })); } catch (e) { toast(e.message, 'err'); }
    }
    setBusy(false);
    if (ok) { toast(`${ok} reminder mail(s) sent`, 'ok'); onSent(); }
    if (!all && idx < parties.length - 1) setIdx(idx + 1);
  };
  return (
    <Modal size="xwide" title={`Payment reminder ${parties.length > 1 ? `(${idx + 1} of ${parties.length})` : ''} — ${p.name}`} onClose={onClose} footer={<>
      {parties.length > 1 && <><Btn disabled={idx === 0} onClick={() => setIdx(idx - 1)}>‹ Prev</Btn><Btn disabled={idx >= parties.length - 1} onClick={() => setIdx(idx + 1)}>Next ›</Btn></>}
      <div className="grow" />
      {done[p.name] && <Badge tone="green">Sent</Badge>}
      <Btn kind="primary" icon="send" busy={busy} disabled={done[p.name]} onClick={() => send(false)}>Send this mail</Btn>
      {parties.length > 1 && <Btn kind="amber" icon="send" busy={busy} onClick={() => { if (confirm(`Send reminder mails to all ${parties.length} selected parties?`)) send(true); }}>Send all {parties.length}</Btn>}
    </>}>
      <div className="grid" style={{ gridTemplateColumns: '360px 1fr' }}>
        <div className="col">
          <Field label="Mail draft"><Select value={tplId} onChange={setTplId} placeholder="Auto (overdue / due-soon)" options={tpls.map((t) => ({ value: String(t.id), label: t.name }))} /></Field>
          <Field label="To"><Input value={m.to} onChange={(v) => setO('to', v)} placeholder="party@email.com" /></Field>
          <Field label="CC"><Input value={m.cc} onChange={(v) => setO('cc', v)} /></Field>
          <Field label="Subject"><Input value={over[p.name]?.subject ?? tpl.subject} onChange={(v) => setO('subject', v)} /></Field>
          <Field label="Message" hint="{bill_table} = bill list"><Textarea style={{ minHeight: 260 }} value={over[p.name]?.body ?? tpl.body} onChange={(v) => setO('body', v)} /></Field>
        </div>
        <div className="card" style={{ padding: 16, background: '#fbfcfd', overflow: 'auto', maxHeight: '64vh' }}>
          <div className="small muted">Subject</div><div className="bold mb">{m.subject}</div>
          <div dangerouslySetInnerHTML={{ __html: m.html }} />
        </div>
      </div>
    </Modal>
  );
}

function PartyModal({ p, data, onClose, onSaved, onSend }) {
  const toast = useToast();
  const [f, setF] = useState({ email: p.email || '', cc: p.cc || '', contact: p.contact || '', phone: p.phone || '', creditDays: p.creditDays ?? '', noAuto: !!p.noAuto });
  const [note, setNote] = useState('');
  const { user } = useMe();
  const save = async () => {
    await rec.update('recv_parties', p.id, { ...f, creditDays: f.creditDays === '' ? null : Number(f.creditDays) });
    toast('Saved', 'ok'); onSaved();
  };
  const addNote = async () => {
    if (!note.trim()) return;
    const followups = [...(p.followups || []), { date: new Date().toISOString(), note, by: user.name }];
    await rec.update('recv_parties', p.id, { followups }); setNote(''); toast('Follow-up note added', 'ok'); onSaved();
  };
  const markPaid = async (b) => { await rec.update('recv_bills', b.id, { status: b.status === 'paid' ? 'open' : 'paid', paidDate: todayISO() }); onSaved(); };
  const setBillCredit = async (b, v) => { await rec.update('recv_bills', b.id, { creditDays: v === '' ? null : Number(v) }); onSaved(); };
  const bills = [...p.bills].sort((a, b) => (a.billDate || '').localeCompare(b.billDate || ''));
  return (
    <Modal size="xwide" title={p.name} onClose={onClose} footer={<><Btn onClick={onClose}>Close</Btn><Btn kind="primary" onClick={save}>Save party settings</Btn><Btn kind="amber" icon="send" onClick={() => onSend([p])}>Send reminder</Btn></>}>
      <div className="grid g4 mb">
        <Stat label="Outstanding" value={'₹ ' + inr0(p.sum.total)} tone="blue" />
        <Stat label="Overdue" value={'₹ ' + inr0(p.sum.overdue)} sub={p.sum.nOver + ' bills'} tone="red" />
        <Stat label="Due soon" value={'₹ ' + inr0(p.sum.dueSoon)} sub={p.sum.nSoon + ' bills'} tone="amber" />
        <Stat label="Last reminder" value={p.lastReminder ? dmy(p.lastReminder.slice(0, 10)) : '—'} tone="grey" />
      </div>
      <div className="grid g5 mb">
        <Field label="Email (To)"><Input value={f.email} onChange={(v) => setF({ ...f, email: v })} /></Field>
        <Field label="CC"><Input value={f.cc} onChange={(v) => setF({ ...f, cc: v })} /></Field>
        <Field label="Contact person"><Input value={f.contact} onChange={(v) => setF({ ...f, contact: v })} /></Field>
        <Field label="Phone"><Input value={f.phone} onChange={(v) => setF({ ...f, phone: v })} /></Field>
        <Field label="Credit days" hint={`(default ${data.settings.defaultCreditDays})`}><Num value={f.creditDays} onChange={(v) => setF({ ...f, creditDays: v })} /></Field>
      </div>
      <Check label="Do not send automatic reminders to this party" checked={f.noAuto} onChange={(v) => setF({ ...f, noAuto: v })} />
      <div className="card mt" style={{ overflow: 'hidden' }}>
        <DataTable rows={bills} pageSize={100} maxHeight={330} rowClass={(b) => { const s = billStatus(b, p, data.settings); return s.state === 'overdue' ? 'row-red' : s.state === 'due-soon' ? 'row-amber' : ''; }} columns={[
          { key: 'billDate', label: 'Date', render: (b) => dmy(b.billDate) },
          { key: 'billNo', label: 'Bill No', render: (b) => <span className="mono">{b.billNo}</span> },
          { key: 'poNo', label: 'P.O. No' },
          { key: 'type', label: 'Type' },
          { key: 'billAmount', label: 'Bill ₹', num: true, render: (b) => inr(b.billAmount) },
          { key: 'adjAmount', label: 'Adj ₹', num: true, render: (b) => (b.adjAmount ? inr(b.adjAmount) : '') },
          { key: 'pending', label: 'Pending ₹', num: true, render: (b) => <b>{inr(b.pending)}</b> },
          { key: 'cd', label: 'Credit', sort: false, render: (b) => <input className="cell num" style={{ width: 52 }} defaultValue={b.creditDays ?? ''} placeholder={String(p.creditDays ?? data.settings.defaultCreditDays)} onBlur={(e) => e.target.value !== String(b.creditDays ?? '') && setBillCredit(b, e.target.value)} /> },
          { key: 'due', label: 'Due date', sortValue: (b) => billStatus(b, p, data.settings).due, render: (b) => dmy(billStatus(b, p, data.settings).due) },
          { key: 'st', label: 'Status', sortValue: (b) => billStatus(b, p, data.settings).daysLeft, render: (b) => { const s = billStatus(b, p, data.settings); const [t, l] = STATE[s.state]; return <Badge tone={t}>{s.state === 'overdue' ? `${-s.daysLeft} days over` : s.state === 'due-soon' ? `in ${s.daysLeft} days` : l}</Badge>; } },
          { key: 'x', label: '', sort: false, render: (b) => <Btn size="xs" kind={b.status === 'paid' ? '' : 'ghost'} onClick={() => markPaid(b)}>{b.status === 'paid' ? 'Undo paid' : 'Mark paid'}</Btn> },
        ]} />
      </div>
      <h4 style={{ margin: '16px 0 8px' }}>Follow-up notes</h4>
      <div className="row"><Input value={note} onChange={setNote} placeholder="e.g. Called accounts, payment promised on 20th" /><Btn onClick={addNote}>Add note</Btn></div>
      <div className="col mt-s small">{[...(p.followups || [])].reverse().map((n, i) => <div key={i}><b>{dmy(n.date.slice(0, 10))}</b> · {n.by}: {n.note}</div>)}</div>
    </Modal>
  );
}

function Overview({ data, reload, initialView }) {
  const [view, setView] = useState(initialView || 'all');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(new Set());
  const [open, setOpen] = useState(null);
  const [send, setSend] = useState(null);
  const t = data.parties.reduce((a, p) => ({ total: a.total + p.sum.total, over: a.over + p.sum.overdue, soon: a.soon + p.sum.dueSoon, nSoon: a.nSoon + (p.sum.nSoon ? 1 : 0), nOver: a.nOver + (p.sum.nOver ? 1 : 0) }), { total: 0, over: 0, soon: 0, nSoon: 0, nOver: 0 });
  const rows = data.parties.filter((p) => (view === 'all' || (view === 'due' && p.sum.nSoon) || (view === 'overdue' && p.sum.nOver) || (view === 'noemail' && !p.email)) && (!q || p.name.toLowerCase().includes(q.toLowerCase())));
  const selected = data.parties.filter((p) => sel.has(p.id));
  return (
    <div className="col gap-l">
      <div className="grid g4">
        <Stat label="Total outstanding" value={'₹ ' + inr0(t.total)} sub={`${data.parties.length} parties · ${data.bills.filter((b) => b.status !== 'paid').length} open bills`} />
        <Stat label="Overdue" value={'₹ ' + inr0(t.over)} sub={`${t.nOver} parties`} tone="red" onClick={() => setView('overdue')} />
        <Stat label={`Due in next ${data.settings.remindBeforeDays} days`} value={'₹ ' + inr0(t.soon)} sub={`${t.nSoon} parties need a reminder`} tone="amber" onClick={() => setView('due')} />
        <Stat label="Auto reminders" value={data.settings.autoSend ? 'ON' : 'OFF'} sub={data.settings.autoSend ? `every ${data.settings.repeatDays} days, daily check` : 'Turn on in Settings tab'} tone={data.settings.autoSend ? 'green' : 'grey'} />
      </div>
      {t.nSoon > 0 && view !== 'due' && <div className="notice row"><b>Reminder:</b> {t.nSoon} parties have bills becoming due within {data.settings.remindBeforeDays} days.<div className="grow" /><Btn size="sm" kind="amber" onClick={() => { setView('due'); setSel(new Set(data.parties.filter((p) => p.sum.nSoon).map((p) => p.id))); }}>Select them</Btn></div>}
      <Card title={<Seg value={view} onChange={(v) => { setView(v); setSel(new Set()); }} options={[{ value: 'all', label: 'All parties' }, { value: 'due', label: 'Due soon' }, { value: 'overdue', label: 'Overdue' }, { value: 'noemail', label: 'No email' }]} />}
        actions={<div className="row"><SearchBox value={q} onChange={setQ} style={{ width: 230 }} />
          <Btn icon="download" size="sm" onClick={() => exportTable('receivables.xlsx', 'Receivables', [{ key: 'name', label: 'Party', width: 40 }, { key: 'email', label: 'Email', width: 28 }, { label: 'Credit days', value: (p) => p.creditDays ?? data.settings.defaultCreditDays }, { label: 'Outstanding', num: true, value: (p) => p.sum.total }, { label: 'Overdue', num: true, value: (p) => p.sum.overdue }, { label: 'Due soon', num: true, value: (p) => p.sum.dueSoon }, { label: 'Next due', value: (p) => dmy(p.sum.nextDue) }], rows)}>Export</Btn>
          <Btn icon="send" kind="amber" size="sm" disabled={!sel.size} onClick={() => setSend(selected)}>Send reminder ({sel.size})</Btn></div>} flush>
        <DataTable rows={rows} selected={sel} onSelect={setSel} onRowClick={setOpen} initialSort={{ key: 'overdue', dir: 'desc' }} rowClass={(p) => (p.sum.nOver ? 'row-red' : p.sum.nSoon ? 'row-amber' : '')} columns={[
          { key: 'name', label: 'Party', render: (p) => <b>{p.name}</b> },
          { key: 'email', label: 'Email', render: (p) => p.email || <span className="muted">— add email</span> },
          { key: 'creditDays', label: 'Credit', num: true, render: (p) => (p.creditDays ?? data.settings.defaultCreditDays) + ' d' },
          { key: 'nOpen', label: 'Bills', num: true, sortValue: (p) => p.sum.nOpen, render: (p) => p.sum.nOpen },
          { key: 'total', label: 'Outstanding ₹', num: true, sortValue: (p) => p.sum.total, render: (p) => inr(p.sum.total) },
          { key: 'overdue', label: 'Overdue ₹', num: true, sortValue: (p) => p.sum.overdue, render: (p) => (p.sum.overdue ? <b style={{ color: 'var(--red)' }}>{inr(p.sum.overdue)}</b> : '—') },
          { key: 'dueSoon', label: 'Due soon ₹', num: true, sortValue: (p) => p.sum.dueSoon, render: (p) => (p.sum.dueSoon ? <b style={{ color: 'var(--orange)' }}>{inr(p.sum.dueSoon)}</b> : '—') },
          { key: 'nextDue', label: 'Next due', sortValue: (p) => p.sum.nextDue || '9', render: (p) => dmy(p.sum.nextDue) },
          { key: 'state', label: 'Status', sortValue: (p) => p.sum.state, render: (p) => { const [tn, l] = STATE[p.sum.state]; return <Badge tone={tn}>{p.sum.state === 'overdue' ? `${l} ${p.sum.maxOverdueDays}d` : l}</Badge>; } },
          { key: 'lastReminder', label: 'Last reminder', render: (p) => (p.lastReminder ? dmy(p.lastReminder.slice(0, 10)) : <span className="muted">never</span>) },
        ]} />
      </Card>
      {open && <PartyModal p={data.parties.find((x) => x.id === open.id) || open} data={data} onClose={() => setOpen(null)} onSaved={reload} onSend={(ps) => { setOpen(null); setSend(ps); }} />}
      {send && <SendModal parties={send} data={data} onClose={() => setSend(null)} onSent={() => { setSel(new Set()); reload(); }} />}
    </div>
  );
}

function Import({ data, reload }) {
  const toast = useToast();
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const read = async ([f]) => {
    if (!f) return;
    try {
      const sheets = await readSheets(f);
      const parties = Object.values(sheets).flatMap(parseReceivableReport);
      if (!parties.length) return toast('No party blocks found. Use the Miracle receivable / outstanding letter report.', 'err');
      setPreview({ parties, file: f.name });
    } catch (e) { toast(e.message, 'err'); }
  };
  const doImport = async () => {
    setBusy(true);
    try {
      await rec.bulk('recv_parties', preview.parties.map(({ bills, ...p }) => p), { upsertKey: 'name' });
      const names = new Set(preview.parties.map((p) => p.name));
      const newKeys = new Set(preview.parties.flatMap((p) => p.bills.map((b) => p.name + '|' + b.billNo)));
      const cleared = data.bills.filter((b) => names.has(b.party) && b.status !== 'paid' && !newKeys.has(b.party + '|' + b.billNo));
      for (const b of cleared) await rec.update('recv_bills', b.id, { status: 'paid', paidDate: todayISO(), pending: 0 });
      const bills = preview.parties.flatMap((p) => p.bills.map((b) => ({ ...b, key: p.name + '|' + b.billNo, status: 'open' })));
      const r = await rec.bulk('recv_bills', bills, { upsertKey: 'key' });
      toast(`Imported: ${r.inserted} new bills, ${r.updated} updated, ${cleared.length} marked paid`, 'ok');
      setPreview(null); reload();
    } catch (e) { toast(e.message, 'err'); }
    setBusy(false);
  };
  return (
    <div className="col gap-l">
      <FileDrop accept=".xls,.xlsx" onFiles={read} title="Upload receivables report (XLS / XLSX)" sub="Each party block (To, … Dear Sir …) with its bill list is read automatically. Bills missing in a new report are marked as paid. Emails and credit days you set are kept." />
      {preview && (
        <Card title={`Preview — ${preview.file}`} actions={<Btn kind="primary" busy={busy} onClick={doImport}>Import {preview.parties.length} parties</Btn>} flush>
          <DataTable rows={preview.parties.map((p, i) => ({ ...p, id: i }))} columns={[
            { key: 'name', label: 'Party', render: (p) => <b>{p.name}</b> },
            { key: 'phone', label: 'Mobile' },
            { key: 'n', label: 'Bills', num: true, render: (p) => p.bills.length },
            { key: 'oldest', label: 'Oldest bill', render: (p) => dmy(p.bills.map((b) => b.billDate).sort()[0]) },
            { key: 'onAccount', label: 'On account (CR)', num: true, render: (p) => inr(p.onAccount) },
            { key: 'total', label: 'Pending ₹', num: true, render: (p) => inr(p.bills.reduce((a, b) => a + b.pending, 0) - p.onAccount) },
          ]} />
        </Card>
      )}
    </div>
  );
}

function AllBills({ data, reload }) {
  const [q, setQ] = useState('');
  const [st, setSt] = useState('open');
  const pmap = new Map(data.parties.map((p) => [p.name, p]));
  const rows = data.bills.filter((b) => (st === 'all' || (st === 'paid' ? b.status === 'paid' : b.status !== 'paid')) && (!q || `${b.party} ${b.billNo} ${b.poNo}`.toLowerCase().includes(q.toLowerCase())))
    .map((b) => ({ ...b, ...billStatus(b, pmap.get(b.party), data.settings), _bs: b.status }));
  return (
    <Card title={<Seg value={st} onChange={setSt} options={[{ value: 'open', label: 'Open bills' }, { value: 'paid', label: 'Paid' }, { value: 'all', label: 'All' }]} />} actions={<SearchBox value={q} onChange={setQ} style={{ width: 260 }} />} flush>
      <DataTable rows={rows} initialSort={{ key: 'due', dir: 'asc' }} rowClass={(b) => (b.state === 'overdue' ? 'row-red' : b.state === 'due-soon' ? 'row-amber' : '')} columns={[
        { key: 'party', label: 'Party' },
        { key: 'billDate', label: 'Bill date', render: (b) => dmy(b.billDate) },
        { key: 'billNo', label: 'Bill No', render: (b) => <span className="mono">{b.billNo}</span> },
        { key: 'poNo', label: 'P.O. No' },
        { key: 'credit', label: 'Credit', num: true, render: (b) => b.credit + ' d' },
        { key: 'due', label: 'Due date', render: (b) => dmy(b.due) },
        { key: 'pending', label: 'Pending ₹', num: true, render: (b) => inr(b.pending) },
        { key: 'daysLeft', label: 'Status', render: (b) => { const [t] = STATE[b.state]; return <Badge tone={t}>{b.state === 'paid' ? 'Paid ' + dmy(b.paidDate) : b.daysLeft < 0 ? `${-b.daysLeft} days over` : `in ${b.daysLeft} days`}</Badge>; } },
      ]} />
    </Card>
  );
}

function Templates() {
  const toast = useToast();
  const [list, setList] = useState(null);
  const [cur, setCur] = useState(null);
  const load = () => loadTemplates('receivables').then((t) => { setList(t); setCur((c) => (c ? t.find((x) => x.id === c.id) || t[0] : t[0])); });
  useEffect(() => { load(); }, []);
  if (!list) return <Spinner />;
  const save = async () => { if (cur.id) await rec.update('mail_templates', cur.id, cur); else await rec.create('mail_templates', { ...cur, module: 'receivables' }); toast('Draft saved', 'ok'); load(); };
  return (
    <div className="split">
      <Card title="Mail drafts" actions={<Btn size="sm" icon="plus" onClick={() => setCur({ name: 'New draft', subject: 'Payment reminder – {party}', body: 'Dear Sir/Madam,\n\n{bill_table}\n\nFor, {company}', module: 'receivables' })}>New</Btn>} flush>
        {list.map((t) => <div key={t.id} className={'list-item' + (cur?.id === t.id ? ' on' : '')} onClick={() => setCur(t)}><b>{t.name}</b><div className="small muted">{t.subject}</div></div>)}
      </Card>
      {cur && (
        <Card title="Edit draft" actions={<>{cur.id && <Btn kind="danger" size="sm" icon="trash" onClick={async () => { if (confirm('Delete draft?')) { await rec.remove('mail_templates', cur.id); setCur(null); load(); } }}>Delete</Btn>}<Btn kind="primary" size="sm" onClick={save}>Save</Btn></>}>
          <div className="col">
            <Field label="Draft name"><Input value={cur.name} onChange={(v) => setCur({ ...cur, name: v })} /></Field>
            <Field label="Subject"><Input value={cur.subject} onChange={(v) => setCur({ ...cur, subject: v })} /></Field>
            <Field label="Body"><Textarea style={{ minHeight: 300 }} value={cur.body} onChange={(v) => setCur({ ...cur, body: v })} /></Field>
            <div className="small muted">Placeholders: <span className="kbd">{'{party}'}</span> <span className="kbd">{'{contact}'}</span> <span className="kbd">{'{total_due}'}</span> <span className="kbd">{'{overdue_amount}'}</span> <span className="kbd">{'{bill_table}'}</span> <span className="kbd">{'{as_on}'}</span> <span className="kbd">{'{max_overdue_days}'}</span> <span className="kbd">{'{bank_details}'}</span> <span className="kbd">{'{company}'}</span></div>
          </div>
        </Card>
      )}
    </div>
  );
}

function Settings({ data, reload }) {
  const toast = useToast();
  const [s, setS] = useState(data.settings);
  return (
    <Card title="Receivable settings" actions={<Btn kind="primary" onClick={async () => { await saveSetting('receivables', s); toast('Saved', 'ok'); reload(); }}>Save</Btn>}>
      <div className="grid g4">
        <Field label="Default credit period (days)"><Num value={s.defaultCreditDays} onChange={(v) => setS({ ...s, defaultCreditDays: v })} /></Field>
        <Field label="Remind before due (days)"><Num value={s.remindBeforeDays} onChange={(v) => setS({ ...s, remindBeforeDays: v })} /></Field>
        <Field label="Repeat reminder every (days)"><Num value={s.repeatDays} onChange={(v) => setS({ ...s, repeatDays: v })} /></Field>
        <Field label="Always CC"><Input value={s.cc} onChange={(v) => setS({ ...s, cc: v })} placeholder="accounts@…" /></Field>
      </div>
      <div className="mt"><Check label="Auto-send reminder mails every morning (due-soon & overdue parties with an email)" checked={s.autoSend} onChange={(v) => setS({ ...s, autoSend: v })} /></div>
      <div className="small muted mt-s">When off, the dashboard only shows the alert and you send mails with one click.</div>
    </Card>
  );
}

function Logs({ data }) {
  return (
    <Card title="Sent reminder mails" flush>
      <DataTable rows={data.logs} columns={[
        { key: 'at', label: 'Sent at', render: (l) => new Date(l.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) },
        { key: 'party', label: 'Party' }, { key: 'to', label: 'To' }, { key: 'template', label: 'Draft' }, { key: 'subject', label: 'Subject' },
        { key: 'amount', label: 'Outstanding ₹', num: true, render: (l) => inr(l.amount) }, { key: 'by', label: 'By' },
      ]} />
    </Card>
  );
}

function Inner() {
  const sp = useSearchParams();
  const [data, reload] = useData();
  const [tab, setTab] = useState('overview');
  if (!data) return <Spinner />;
  return (
    <>
      <Tabs value={tab} onChange={setTab} tabs={[
        { key: 'overview', label: 'Parties & reminders', icon: 'rupee', count: data.parties.length }, { key: 'bills', label: 'All bills', icon: 'file' },
        { key: 'import', label: 'Import report', icon: 'upload' }, { key: 'templates', label: 'Mail drafts', icon: 'mail' }, { key: 'logs', label: 'Mail log', icon: 'clock' }, { key: 'settings', label: 'Settings', icon: 'settings' },
      ]} />
      {tab === 'overview' && (data.parties.length ? <Overview data={data} reload={reload} initialView={sp.get('view')} /> : <div className="notice blue">No receivables yet. Go to <b>Import report</b> and upload the receivables XLS.</div>)}
      {tab === 'bills' && <AllBills data={data} reload={reload} />}
      {tab === 'import' && <Import data={data} reload={() => { reload(); setTab('overview'); }} />}
      {tab === 'templates' && <Templates />}
      {tab === 'logs' && <Logs data={data} />}
      {tab === 'settings' && <Settings data={data} reload={reload} />}
    </>
  );
}

export default function ReceivablesPage() {
  return <Guard module="receivables"><Suspense><Inner /></Suspense></Guard>;
}
