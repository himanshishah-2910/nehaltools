'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Guard, useMe } from '@/components/Shell';
import { api, rec, getSettings } from '@/lib/client/api';
import { readSheets, exportTable } from '@/lib/client/excel';
import { loadTemplates } from '@/lib/client/templates';
import { Btn, Card, DataTable, Field, FileDrop, Input, Num, Modal, Select, Stat, Tabs, Badge, Textarea, SearchBox, Seg, useToast, Spinner, Check } from '@/components/ui';
import Icon from '@/components/Icon';
import { parseQuotationSheet, normPerson } from '@/lib/shared/imports';
import { fill } from '@/lib/shared/receivables';
import { addDays, dmy, inr, norm, todayISO } from '@/lib/shared/format';

const isWon = (q) => /DONE|WON|ORDER/i.test(q.orderStatus || '');
const isClosed = (q) => /CLOSE|LOST|REGRET/i.test(q.orderStatus || '');
const isOpen = (q) => !isWon(q) && !isClosed(q);
const qDate = (q) => q.sendingDate || q.receivingDate || '';
function statusBadge(q) {
  if (isWon(q)) return <Badge tone="green">Order done</Badge>;
  if (isClosed(q)) return <Badge>Closed</Badge>;
  if (q.followUpDate && q.followUpDate <= todayISO()) return <Badge tone="red">Follow-up due</Badge>;
  return <Badge tone="amber">Open</Badge>;
}

function QuotationForm({ q, all, parties, makers, onClose, onSaved }) {
  const toast = useToast();
  const { user } = useMe();
  const [f, setF] = useState({ receivingDate: todayISO(), sendingDate: todayISO(), sendStatus: 'OK', mode: 'MAIL', maker: normPerson(user.name), followUpDate: addDays(todayISO(), 3), ...q });
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((o) => ({ ...o, [k]: v }));
  const pickParty = (name) => {
    const up = name.toUpperCase();
    const last = [...all].reverse().find((x) => norm(x.party) === norm(up));
    const c = parties.find((p) => norm(p.name) === norm(up));
    setF((o) => ({ ...o, party: up, person: o.person || last?.person || c?.contact || '', email: o.email || last?.email || c?.email || '', mode: last?.mode || o.mode }));
  };
  const save = async () => {
    if (!f.party) return toast('Party name is required', 'err');
    setBusy(true);
    try {
      const data = { ...f, party: f.party.toUpperCase(), maker: normPerson(f.maker), followUpBy: normPerson(f.followUpBy) };
      if (f.id) await rec.update('quotations', f.id, data); else await rec.create('quotations', { ...data, sr: (all.reduce((m, x) => Math.max(m, x.sr || 0), 0) || all.length) + 1 });
      // party master: remember contact person and email
      if (data.email || data.person) await rec.bulk('clients', [{ name: data.party, ...(data.email ? { email: data.email } : {}), ...(data.person ? { contact: data.person } : {}) }], { upsertKey: 'name' });
      toast('Quotation saved', 'ok'); onSaved();
    } catch (e) { toast(e.message, 'err'); }
    setBusy(false);
  };
  const del = async () => { if (confirm('Delete this quotation?')) { await rec.remove('quotations', f.id); onSaved(); } };
  return (
    <Modal size="wide" title={f.id ? `Quotation ${f.qtNo || ''} — ${f.party}` : 'New quotation'} onClose={onClose} footer={<>{f.id && <Btn kind="danger" icon="trash" onClick={del}>Delete</Btn>}<div className="grow" /><Btn onClick={onClose}>Cancel</Btn><Btn kind="primary" busy={busy} onClick={save}>Save</Btn></>}>
      <datalist id="qt-parties">{parties.map((p) => <option key={p.name} value={p.name} />)}</datalist>
      <datalist id="qt-makers">{makers.map((m) => <option key={m} value={m} />)}</datalist>
      <div className="grid g4">
        <Field label="Receiving date"><Input type="date" value={f.receivingDate} onChange={(v) => set('receivingDate', v)} /></Field>
        <Field label="Sending date"><Input type="date" value={f.sendingDate} onChange={(v) => set('sendingDate', v)} /></Field>
        <Field label="QT No."><Input value={f.qtNo} onChange={(v) => set('qtNo', v)} placeholder="QT-12 / EXL-4" /></Field>
        <Field label="Mode"><Select value={f.mode} onChange={(v) => set('mode', v)} options={['MAIL', 'WP', 'WP 8000', 'WP 519', 'WHATSAPP', 'CALL', 'VISIT', 'OTHER']} /></Field>
        <Field label="Party name" style={{ gridColumn: 'span 2' }}><Input list="qt-parties" value={f.party} onChange={(v) => set('party', v)} onBlur={(e) => e.target.value && pickParty(e.target.value)} /></Field>
        <Field label="Person name"><Input value={f.person} onChange={(v) => set('person', v)} /></Field>
        <Field label="Party email"><Input value={f.email} onChange={(v) => set('email', v)} placeholder="for follow-up mails" /></Field>
        <Field label="Maker name"><Input list="qt-makers" value={f.maker} onChange={(v) => set('maker', v)} /></Field>
        <Field label="Send status"><Select value={f.sendStatus} onChange={(v) => set('sendStatus', v)} options={['OK', 'PENDING', 'NOT SENT']} /></Field>
        <Field label="No. of items"><Num value={f.items} onChange={(v) => set('items', v)} /></Field>
        <Field label="Amount ₹"><Num value={f.amount} onChange={(v) => set('amount', v)} /></Field>
        <Field label="Follow-up by"><Input list="qt-makers" value={f.followUpBy} onChange={(v) => set('followUpBy', v)} /></Field>
        <Field label="Next follow-up date"><Input type="date" value={f.followUpDate} onChange={(v) => set('followUpDate', v)} /></Field>
        <Field label="Follow-up status" style={{ gridColumn: 'span 2' }}><Input value={f.followUpStatus} onChange={(v) => set('followUpStatus', v)} placeholder="e.g. CALL KRSE / ORDER APSE" /></Field>
        <Field label="Order status"><Select value={f.orderStatus} onChange={(v) => set('orderStatus', v)} placeholder="Open" options={['DONE', 'CLOSE', 'HOLD']} /></Field>
        <Field label="PO No."><Input value={f.poNo} onChange={(v) => set('poNo', v)} /></Field>
        <Field label="PO date"><Input type="date" value={f.poDate} onChange={(v) => set('poDate', v)} /></Field>
        <Field label="PO amount ₹"><Num value={f.poAmount} onChange={(v) => set('poAmount', v)} /></Field>
      </div>
      {(f.followups || []).length > 0 && (
        <div className="mt"><h4 style={{ margin: '0 0 6px' }}>Follow-up history</h4>
          {[...f.followups].reverse().map((x, i) => <div key={i} className="small"><b>{dmy(x.date?.slice(0, 10))}</b> · {x.by} · {x.mailed ? <Badge tone="blue">mail</Badge> : null} {x.note}</div>)}
        </div>
      )}
    </Modal>
  );
}

function FollowMail({ list, onClose, onSent }) {
  const toast = useToast();
  const { user, company } = useMe();
  const [tpls, setTpls] = useState([]);
  const [tid, setTid] = useState('');
  const [i, setI] = useState(0);
  const [ov, setOv] = useState({});
  const [busy, setBusy] = useState(false);
  const [next, setNext] = useState(3);
  useEffect(() => { loadTemplates('quotations').then((t) => { setTpls(t); setTid(String(t[0]?.id || '')); }); }, []);
  const q = list[i];
  const tpl = tpls.find((t) => String(t.id) === tid);
  if (!tpl || !q) return <Modal title="Follow-up mail" onClose={onClose}><Spinner /></Modal>;
  const vars = { person: q.person || 'Sir/Madam', party: q.party, qt_no: q.qtNo || '', qt_date: dmy(qDate(q)), company: company?.name || 'Nehal Tools', sender: user.name, items: q.items || '', amount: q.amount ? inr(q.amount) : '' };
  const o = ov[q.id] || {};
  const m = { to: o.to ?? q.email ?? '', subject: o.subject ?? fill(tpl.subject, vars), body: o.body ?? fill(tpl.body, vars) };
  const setO = (k, v) => setOv({ ...ov, [q.id]: { ...o, [k]: v } });
  const send = async () => {
    if (!m.to) return toast('Add the party email first', 'err');
    setBusy(true);
    try {
      await api('/api/mail/send', { method: 'POST', body: { to: m.to, subject: m.subject, text: m.body, html: m.body.replace(/&/g, '&amp;').replace(/</g, '&lt;').split('\n').join('<br>') } });
      const followups = [...(q.followups || []), { date: new Date().toISOString(), by: user.name, note: 'Follow-up mail sent: ' + m.subject, mailed: true }];
      await rec.update('quotations', q.id, { email: m.to, followups, followUpDate: addDays(todayISO(), Number(next) || 3), followUpStatus: 'MAIL SENT ' + dmy(todayISO()) });
      if (m.to) await rec.bulk('clients', [{ name: q.party, email: m.to }], { upsertKey: 'name' });
      toast('Follow-up mail sent to ' + q.party, 'ok'); onSent();
      if (i < list.length - 1) setI(i + 1); else onClose();
    } catch (e) { toast(e.message, 'err'); }
    setBusy(false);
  };
  return (
    <Modal size="wide" title={`Follow-up mail ${list.length > 1 ? `(${i + 1}/${list.length})` : ''} — ${q.party} · ${q.qtNo || ''}`} onClose={onClose} footer={<>
      {list.length > 1 && <><Btn disabled={!i} onClick={() => setI(i - 1)}>‹</Btn><Btn disabled={i >= list.length - 1} onClick={() => setI(i + 1)}>Skip ›</Btn></>}
      <div className="grow" /><span className="small muted">Next follow-up in</span><div style={{ width: 70 }}><Num value={next} onChange={setNext} /></div><span className="small muted">days</span>
      <Btn kind="primary" icon="send" busy={busy} onClick={send}>Send mail</Btn></>}>
      <div className="col">
        <div className="grid g2"><Field label="Draft"><Select value={tid} onChange={setTid} options={tpls.map((t) => ({ value: String(t.id), label: t.name }))} /></Field><Field label="To"><Input value={m.to} onChange={(v) => setO('to', v)} placeholder="party email" /></Field></div>
        <Field label="Subject"><Input value={m.subject} onChange={(v) => setO('subject', v)} /></Field>
        <Field label="Message"><Textarea style={{ minHeight: 240 }} value={m.body} onChange={(v) => setO('body', v)} /></Field>
      </div>
    </Modal>
  );
}

function QuoteTable({ rows, onOpen, onFollow, title, actions }) {
  const [q, setQ] = useState('');
  const [st, setSt] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sel, setSel] = useState(new Set());
  const view = rows.filter((x) => (st === 'all' || (st === 'open' && isOpen(x)) || (st === 'due' && isOpen(x) && x.followUpDate && x.followUpDate <= todayISO()) || (st === 'won' && isWon(x)) || (st === 'closed' && isClosed(x)))
    && (!q || `${x.party} ${x.qtNo} ${x.person} ${x.followUpStatus}`.toLowerCase().includes(q.toLowerCase()))
    && (!from || qDate(x) >= from) && (!to || qDate(x) <= to));
  return (
    <Card title={title || <Seg value={st} onChange={setSt} options={[{ value: 'all', label: 'All' }, { value: 'open', label: 'Open' }, { value: 'due', label: 'Follow-up due' }, { value: 'won', label: 'Order done' }, { value: 'closed', label: 'Closed' }]} />}
      actions={<div className="row wrap">
        <Input type="date" value={from} onChange={setFrom} style={{ width: 140 }} /><span className="muted">to</span><Input type="date" value={to} onChange={setTo} style={{ width: 140 }} />
        <SearchBox value={q} onChange={setQ} style={{ width: 200 }} placeholder="Party, QT no…" />
        <Btn size="sm" icon="download" onClick={() => exportTable('quotations.xlsx', 'Quotations', [
          { key: 'sr', label: 'SR.NO.' }, { label: 'RECEIVING DATE', value: (r) => dmy(r.receivingDate) }, { label: 'SENDING DATE', value: (r) => dmy(r.sendingDate) }, { key: 'qtNo', label: 'QT NO.' }, { key: 'party', label: 'PARTY NAME', width: 34 },
          { key: 'mode', label: 'MODE' }, { key: 'person', label: 'PERSON NAME', width: 22 }, { key: 'maker', label: 'MAKER NAME' }, { key: 'sendStatus', label: 'SEND STATUS' }, { key: 'followUpBy', label: 'FOLLOW UP BY' },
          { label: 'FOLLOW UP DATE', value: (r) => dmy(r.followUpDate) }, { key: 'followUpStatus', label: 'FOLLOW UP STATUS', width: 30 }, { key: 'items', label: 'NO.OF ITEM' }, { key: 'amount', label: 'AMT.' }, { key: 'orderStatus', label: 'ORDER STATUS' },
          { key: 'poAmount', label: 'PO AMT' }, { label: 'PO DATE', value: (r) => dmy(r.poDate) }, { key: 'poNo', label: 'PO NO.' }, { key: 'email', label: 'EMAIL', width: 26 }], view)}>Export</Btn>
        <Btn size="sm" icon="mail" kind="amber" disabled={!sel.size} onClick={() => onFollow(view.filter((x) => sel.has(x.id)))}>Follow-up mail ({sel.size})</Btn>
        {actions}
      </div>} flush>
      <DataTable rows={view} selected={sel} onSelect={setSel} onRowClick={onOpen} initialSort={{ key: 'date', dir: 'desc' }}
        rowClass={(x) => (isOpen(x) && x.followUpDate && x.followUpDate <= todayISO() ? 'row-amber' : '')} columns={[
          { key: 'date', label: 'Date', sortValue: qDate, render: (x) => dmy(qDate(x)) },
          { key: 'qtNo', label: 'QT No', render: (x) => <span className="mono">{x.qtNo}</span> },
          { key: 'party', label: 'Party', render: (x) => <b>{x.party}</b> },
          { key: 'person', label: 'Person' },
          { key: 'mode', label: 'Mode' },
          { key: 'maker', label: 'Maker' },
          { key: 'followUpBy', label: 'F/U by' },
          { key: 'followUpDate', label: 'Next F/U', render: (x) => dmy(x.followUpDate) },
          { key: 'followUpStatus', label: 'F/U status', render: (x) => <span className="small">{x.followUpStatus}</span> },
          { key: 'amount', label: 'Amt ₹', num: true, render: (x) => (x.amount ? inr(x.amount, 0) : '') },
          { key: 'st', label: 'Status', sortValue: (x) => (isWon(x) ? 2 : isClosed(x) ? 3 : 1), render: statusBadge },
          { key: 'e', label: '', sort: false, render: (x) => isOpen(x) && <Btn size="xs" icon="mail" kind="ghost" title="Send follow-up mail" onClick={(e) => { e.stopPropagation(); onFollow([x]); }} /> },
        ]} />
    </Card>
  );
}

function PersonDash({ name, rows }) {
  const open = rows.filter(isOpen), won = rows.filter(isWon), closed = rows.filter(isClosed);
  const due = open.filter((x) => x.followUpDate && x.followUpDate <= todayISO());
  const month = todayISO().slice(0, 7);
  const conv = won.length + closed.length ? Math.round((won.length / (won.length + closed.length)) * 100) : 0;
  return (
    <div className="grid g5 mb">
      <Stat label="Total quotations" value={rows.length} sub={`${rows.filter((x) => qDate(x).startsWith(month)).length} this month`} />
      <Stat label="Open" value={open.length} tone="amber" />
      <Stat label="Follow-up due" value={due.length} tone="red" />
      <Stat label="Order done" value={won.length} tone="green" />
      <Stat label="Conversion" value={conv + '%'} sub={`${closed.length} closed`} tone="violet" />
    </div>
  );
}

function Inner() {
  const sp = useSearchParams();
  const toast = useToast();
  const [all, setAll] = useState(null);
  const [parties, setParties] = useState([]);
  const [tab, setTab] = useState(sp.get('view') === 'due' ? 'due' : 'folders');
  const [groupBy, setGroupBy] = useState('maker');
  const [folder, setFolder] = useState(null);
  const [edit, setEdit] = useState(null);
  const [follow, setFollow] = useState(null);
  const [imp, setImp] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = async () => { setAll(await rec.list('quotations')); rec.list('clients').then(setParties).catch(() => {}); };
  useEffect(() => { load(); }, []);
  const makers = useMemo(() => Array.from(new Set((all || []).flatMap((x) => [x.maker, x.followUpBy]).filter(Boolean))).sort(), [all]);
  const folders = useMemo(() => {
    const m = new Map();
    for (const x of all || []) { const k = x[groupBy] || '(not set)'; if (!m.has(k)) m.set(k, []); m.get(k).push(x); }
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [all, groupBy]);
  const qParties = useMemo(() => {
    const m = new Map();
    for (const x of all || []) {
      const k = norm(x.party); if (!k) continue;
      const p = m.get(k) || { id: k, name: x.party, count: 0, won: 0, person: '', email: '', last: '' };
      p.count++; if (isWon(x)) p.won++;
      if (qDate(x) >= p.last) { p.last = qDate(x); p.person = x.person || p.person; p.email = x.email || p.email; }
      m.set(k, p);
    }
    for (const c of parties) { const p = m.get(norm(c.name)); if (p) { p.email = p.email || c.email; p.person = p.person || c.contact; } }
    return [...m.values()];
  }, [all, parties]);
  if (!all) return <Spinner />;
  const readImport = async ([f]) => {
    if (!f) return;
    const sheets = await readSheets(f);
    const rows = Object.values(sheets).flatMap(parseQuotationSheet);
    if (!rows.length) return toast('No quotation rows found (need a "QT NO." column)', 'err');
    setImp({ rows, file: f.name, replace: all.length === 0 });
  };
  const doImport = async () => {
    setBusy(true);
    try { await rec.bulk('quotations', imp.rows, { replaceAll: imp.replace }); toast(`${imp.rows.length} quotations imported`, 'ok'); setImp(null); await load(); setTab('folders'); } catch (e) { toast(e.message, 'err'); }
    setBusy(false);
  };
  const dueAll = all.filter((x) => isOpen(x) && x.followUpDate && x.followUpDate <= todayISO());
  const newBtn = <Btn size="sm" kind="primary" icon="plus" onClick={() => setEdit({ maker: folder && groupBy === 'maker' ? folder : undefined })}>New quotation</Btn>;
  return (
    <>
      <Tabs value={tab} onChange={(t) => { setTab(t); setFolder(null); }} tabs={[
        { key: 'folders', label: 'Folders', icon: 'folder' }, { key: 'all', label: 'All quotations', icon: 'quote', count: all.length },
        { key: 'due', label: 'Follow-ups due', icon: 'bell', count: dueAll.length }, { key: 'parties', label: 'Party master', icon: 'user', count: qParties.length },
        { key: 'drafts', label: 'Mail drafts', icon: 'mail' }, { key: 'import', label: 'Import', icon: 'upload' },
      ]} />
      {tab === 'folders' && !folder && (
        <div className="col">
          <div className="row between"><div className="row"><span className="muted small">Folders by</span><Seg value={groupBy} onChange={setGroupBy} options={[{ value: 'maker', label: 'Maker' }, { value: 'followUpBy', label: 'Follow-up by' }]} /></div>{newBtn}</div>
          <div className="grid g4">
            {folders.map(([k, rows]) => {
              const due = rows.filter((x) => isOpen(x) && x.followUpDate && x.followUpDate <= todayISO()).length;
              return (
                <div key={k} className="folder" onClick={() => setFolder(k)}>
                  <div className="fi"><Icon name="folder" /></div>
                  <div className="grow"><b>{k}</b><div className="small muted">{rows.length} quotations · {rows.filter(isOpen).length} open</div></div>
                  {due > 0 && <Badge tone="red">{due} due</Badge>}
                </div>
              );
            })}
          </div>
          {!all.length && <div className="notice blue">No quotations yet — use <b>Import</b> to load your quotation Excel, or add a new one.</div>}
        </div>
      )}
      {tab === 'folders' && folder && (
        <div className="col">
          <div className="row"><Btn size="sm" onClick={() => setFolder(null)}>‹ All folders</Btn><h3 style={{ margin: 0 }}><Icon name="folder" size={16} /> {folder}</h3></div>
          <PersonDash name={folder} rows={all.filter((x) => (x[groupBy] || '(not set)') === folder)} />
          <QuoteTable rows={all.filter((x) => (x[groupBy] || '(not set)') === folder)} onOpen={setEdit} onFollow={setFollow} actions={newBtn} />
        </div>
      )}
      {tab === 'all' && <><PersonDash rows={all} /><QuoteTable rows={all} onOpen={setEdit} onFollow={setFollow} actions={newBtn} /></>}
      {tab === 'due' && <QuoteTable title="Follow-ups due today or earlier" rows={dueAll} onOpen={setEdit} onFollow={setFollow} />}
      {tab === 'parties' && (
        <Card title="Party master (from quotations)" flush>
          <DataTable rows={qParties} initialSort={{ key: 'count', dir: 'desc' }} columns={[
            { key: 'name', label: 'Party', render: (p) => <b>{p.name}</b> }, { key: 'person', label: 'Last person' }, { key: 'email', label: 'Email', render: (p) => p.email || <span className="muted">—</span> },
            { key: 'count', label: 'Quotations', num: true }, { key: 'won', label: 'Orders', num: true }, { key: 'last', label: 'Last quotation', render: (p) => dmy(p.last) },
            { key: 'x', label: '', sort: false, render: (p) => <Btn size="xs" icon="plus" onClick={() => setEdit({ party: p.name, person: p.person, email: p.email })}>New QT</Btn> },
          ]} />
        </Card>
      )}
      {tab === 'drafts' && <QtTemplates />}
      {tab === 'import' && (
        <div className="col">
          <FileDrop accept=".xls,.xlsx" onFiles={readImport} title="Upload quotation register (Excel)" sub="Columns: SR.NO, RECEIVING DATE, SENDING DATE, QT NO., PARTY NAME, MODE, PERSON NAME, MAKER NAME, SEND STATUS, FOLLOW UP BY/DATE/STATUS, NO.OF ITEM, AMT., ORDER STATUS, PO AMT/DATE/NO." />
          {imp && (
            <Card title={`${imp.rows.length} quotations found in ${imp.file}`} actions={<div className="row"><Check label="Replace all existing quotations" checked={imp.replace} onChange={(v) => setImp({ ...imp, replace: v })} /><Btn kind="primary" busy={busy} onClick={doImport}>Import</Btn></div>}>
              <div className="small muted">Makers: {Array.from(new Set(imp.rows.map((r) => r.maker).filter(Boolean))).join(', ')}</div>
            </Card>
          )}
        </div>
      )}
      {edit && <QuotationForm q={edit} all={all} parties={[...qParties.map((p) => ({ name: p.name, contact: p.person, email: p.email })), ...parties]} makers={makers} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
      {follow && <FollowMail list={follow} onClose={() => setFollow(null)} onSent={load} />}
    </>
  );
}

function QtTemplates() {
  const toast = useToast();
  const [list, setList] = useState(null);
  const [cur, setCur] = useState(null);
  const load = () => loadTemplates('quotations').then((t) => { setList(t); setCur((c) => (c ? t.find((x) => x.id === c.id) || t[0] : t[0])); });
  useEffect(() => { load(); }, []);
  if (!list) return <Spinner />;
  return (
    <div className="split">
      <Card title="Follow-up drafts" actions={<Btn size="sm" icon="plus" onClick={() => setCur({ name: 'New draft', subject: 'Follow-up: quotation {qt_no}', body: 'Dear {person},\n\n…\n\nRegards,\n{sender}\n{company}', module: 'quotations' })}>New</Btn>} flush>
        {list.map((t) => <div key={t.id} className={'list-item' + (cur?.id === t.id ? ' on' : '')} onClick={() => setCur(t)}><b>{t.name}</b><div className="small muted">{t.subject}</div></div>)}
      </Card>
      {cur && (
        <Card title="Edit draft" actions={<>{cur.id && <Btn size="sm" kind="danger" icon="trash" onClick={async () => { if (confirm('Delete?')) { await rec.remove('mail_templates', cur.id); setCur(null); load(); } }}>Delete</Btn>}<Btn size="sm" kind="primary" onClick={async () => { if (cur.id) await rec.update('mail_templates', cur.id, cur); else await rec.create('mail_templates', cur); toast('Saved', 'ok'); load(); }}>Save</Btn></>}>
          <div className="col">
            <Field label="Name"><Input value={cur.name} onChange={(v) => setCur({ ...cur, name: v })} /></Field>
            <Field label="Subject"><Input value={cur.subject} onChange={(v) => setCur({ ...cur, subject: v })} /></Field>
            <Field label="Body"><Textarea style={{ minHeight: 260 }} value={cur.body} onChange={(v) => setCur({ ...cur, body: v })} /></Field>
            <div className="small muted">Placeholders: {['{person}', '{party}', '{qt_no}', '{qt_date}', '{items}', '{amount}', '{sender}', '{company}'].map((p) => <span key={p} className="kbd" style={{ marginRight: 4 }}>{p}</span>)}</div>
          </div>
        </Card>
      )}
    </div>
  );
}

export default function QuotationsPage() {
  return <Guard module="quotations"><Suspense><Inner /></Suspense></Guard>;
}
