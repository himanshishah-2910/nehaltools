'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Guard, useMe } from '@/components/Shell';
import { api, rec } from '@/lib/client/api';
import { exportTable } from '@/lib/client/excel';
import { Btn, Card, DataTable, Field, Input, Modal, Tabs, Badge, Textarea, SearchBox, useToast, Spinner, Stat, Select } from '@/components/ui';
import Icon from '@/components/Icon';
import { dmy, todayISO, addDays } from '@/lib/shared/format';

const DEFAULT_FILTERS = [
  { name: 'Inquiry', color: '#c8770a', query: 'subject:(enquiry OR inquiry OR rfq OR "request for quotation" OR quotation OR quote OR requirement)' },
  { name: 'Purchase Order', color: '#1d4e89', query: 'subject:("purchase order" OR "po no" OR "p.o." OR "work order" OR "order confirmation")' },
  { name: 'Payments', color: '#1e8449', query: 'subject:(payment OR remittance OR neft OR rtgs OR utr OR "payment advice")' },
  { name: 'Invoices / Bills', color: '#6c4fb3', query: 'subject:(invoice OR bill OR "tax invoice")' },
  { name: 'With attachment', color: '#4a5666', query: 'has:attachment' },
  { name: 'Unread', color: '#c0392b', query: 'is:unread' },
];
const gdate = (iso) => iso.replace(/-/g, '/');
const who = (a) => (a?.[0] ? a[0].name || a[0].address : '');

function useFilters() {
  const [list, setList] = useState(null);
  const load = async () => {
    let l = await rec.list('mail_filters');
    if (!l.length) { await rec.bulk('mail_filters', DEFAULT_FILTERS.map((f, i) => ({ ...f, order: i }))); l = await rec.list('mail_filters'); }
    setList(l.sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
  };
  useEffect(() => { load(); }, []);
  return [list, load];
}

function DraftCard({ draft, onSent, onDiscard, replyTo }) {
  const toast = useToast();
  const [d, setD] = useState(draft);
  const [busy, setBusy] = useState(false);
  useEffect(() => setD(draft), [draft]);
  const send = async () => {
    setBusy(true);
    try {
      await api('/api/mail/send', { method: 'POST', body: { to: d.to, cc: d.cc || undefined, subject: d.subject, text: d.body, html: d.body.replace(/&/g, '&amp;').replace(/</g, '&lt;').split('\n').join('<br>'), inReplyTo: replyTo?.messageId, references: replyTo?.messageId } });
      toast('Mail sent to ' + d.to, 'ok'); onSent();
    } catch (e) { toast(e.message, 'err'); }
    setBusy(false);
  };
  return (
    <div className="card" style={{ padding: 12, borderColor: 'var(--amber)', alignSelf: 'stretch' }}>
      <div className="row mb"><Badge tone="amber"><Icon name="edit" size={12} /> Draft — review before sending</Badge></div>
      <div className="grid g2" style={{ gap: 8 }}>
        <Field label="To"><Input value={d.to} onChange={(v) => setD({ ...d, to: v })} /></Field>
        <Field label="CC"><Input value={d.cc} onChange={(v) => setD({ ...d, cc: v })} /></Field>
      </div>
      <Field label="Subject" style={{ marginTop: 8 }}><Input value={d.subject} onChange={(v) => setD({ ...d, subject: v })} /></Field>
      <Field label="Body" style={{ marginTop: 8 }}><Textarea style={{ minHeight: 160 }} value={d.body} onChange={(v) => setD({ ...d, body: v })} /></Field>
      <div className="row mt-s"><div className="grow" /><Btn size="sm" onClick={onDiscard}>Discard</Btn><Btn size="sm" kind="primary" icon="send" busy={busy} onClick={send}>Send</Btn></div>
    </div>
  );
}

function Mailbox({ filters, reloadFilters }) {
  const toast = useToast();
  const [mailbox, setMailbox] = useState('INBOX');
  const [filter, setFilter] = useState(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [client, setClient] = useState('');
  const [q, setQ] = useState('');
  const [list, setList] = useState(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState(null);
  const [mail, setMail] = useState(null);
  const [chat, setChat] = useState([]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [draft, setDraft] = useState(null);
  const [editF, setEditF] = useState(null);
  const chatEnd = useRef();
  const query = () => {
    const parts = [];
    if (filter) parts.push(filter.query);
    if (from) parts.push('after:' + gdate(from));
    if (to) parts.push('before:' + gdate(addDays(to, 1)));
    if (client) parts.push(`(from:${client.includes(' ') ? `"${client}"` : client} OR "${client}")`);
    if (q) parts.push(q);
    return parts.join(' ');
  };
  const load = async (more) => {
    setLoading(true); setErr('');
    try {
      const p = new URLSearchParams({ q: query(), mailbox, limit: '40' });
      if (more && list?.length) p.set('before', String(list[list.length - 1].uid));
      const r = await api('/api/mail/list?' + p);
      setList(more ? [...list, ...r.items] : r.items); setTotal(r.total);
    } catch (e) { setErr(e.message); setList([]); }
    setLoading(false);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [mailbox, filter, from, to]);
  useEffect(() => { chatEnd.current?.scrollIntoView({ behavior: 'smooth' }); }, [chat, thinking, draft]);
  const openMail = async (m) => {
    setOpen(m.uid); setMail(null);
    try { setMail(await api(`/api/mail/message?uid=${m.uid}&mailbox=${mailbox}`)); } catch (e) { toast(e.message, 'err'); }
  };
  const ask = async (text) => {
    const msg = (text ?? input).trim();
    if (!msg) return;
    setInput('');
    const msgs = [...chat, { role: 'user', content: msg }];
    setChat(msgs); setThinking(true);
    try {
      const ctx = mail ? { uid: mail.uid, from: mail.from.map((f) => `${f.name} <${f.address}>`).join(', '), subject: mail.subject, text: mail.text || mail.html?.replace(/<[^>]+>/g, ' ') } : null;
      const r = await api('/api/mail/chat', { method: 'POST', body: { messages: msgs, context: ctx } });
      setChat([...msgs, { role: 'assistant', content: r.reply || (r.draft ? 'I prepared a draft below — check it and press Send.' : ''), steps: r.steps }]);
      if (r.draft) setDraft(r.draft);
    } catch (e) { setChat([...msgs, { role: 'assistant', content: '⚠ ' + e.message }]); }
    setThinking(false);
  };
  const quick = mail
    ? ['Summarize this mail in 3 lines', 'Draft a polite reply', 'Is this an enquiry? List the items and quantities', 'Translate this mail to Gujarati']
    : ['Show today’s enquiry mails', 'Any payment mails this week?', 'Summarize unread mails', 'Find mails from Godrej'];
  return (
    <div className="mail-layout">
      {/* LEFT: mail list */}
      <div className="card pane">
        <div className="card-h" style={{ gap: 6 }}>
          <select className="select sm" style={{ width: 92 }} value={mailbox} onChange={(e) => setMailbox(e.target.value)}><option value="INBOX">Inbox</option><option value="ALL">All mail</option><option value="SENT">Sent</option></select>
          <form className="grow" onSubmit={(e) => { e.preventDefault(); load(); }}><SearchBox value={q} onChange={setQ} placeholder="Search mails…" /></form>
          <Btn size="sm" kind="ghost" icon="refresh" onClick={() => load()} />
        </div>
        <div className="small muted" style={{ padding: '6px 12px', borderBottom: '1px solid var(--line-2)' }}>{filter ? <><span className="dot" style={{ color: filter.color }} /> {filter.name} · </> : ''}{loading ? 'Loading…' : `${total} mails`}</div>
        <div className="pane-scroll">
          {err && <div className="notice red" style={{ margin: 10 }}>{err}</div>}
          {list?.map((m) => (
            <div key={m.uid} className={'mail-row' + (open === m.uid ? ' on' : '') + (m.seen ? '' : ' unread')} onClick={() => openMail(m)}>
              <div className="row"><div className="f grow">{who(m.from)}</div><span className="small muted nowrap">{new Date(m.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</span></div>
              <div className="s">{m.subject}</div>
            </div>
          ))}
          {list && list.length < total && <div style={{ padding: 10, textAlign: 'center' }}><Btn size="sm" busy={loading} onClick={() => load(true)}>Load more</Btn></div>}
          {!list && <div className="empty"><Spinner /></div>}
        </div>
      </div>
      {/* CENTER: mail + chatbot */}
      <div className="card pane">
        {open && (
          <div style={{ borderBottom: '1px solid var(--line)', maxHeight: '45%', overflowY: 'auto', padding: '12px 16px', background: '#fbfcfd' }}>
            {!mail ? <Spinner /> : (
              <>
                <div className="row top"><div className="grow"><b style={{ fontSize: 15 }}>{mail.subject}</b><div className="small muted">{mail.from.map((f) => `${f.name} <${f.address}>`).join(', ')} · {new Date(mail.date).toLocaleString('en-IN')}</div></div>
                  <Btn size="xs" kind="ghost" icon="x" onClick={() => { setOpen(null); setMail(null); }} /></div>
                {mail.attachments.length > 0 && <div className="row wrap mt-s">{mail.attachments.map((a) => <a key={a.index} className="badge blue" href={`/api/mail/attachment?uid=${mail.uid}&mailbox=${mailbox}&i=${a.index}`} target="_blank" rel="noreferrer"><Icon name="file" size={12} /> {a.filename}</a>)}</div>}
                <div className="mailbody mt-s">{mail.text || mail.html?.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s{3,}/g, '\n\n')}</div>
              </>
            )}
          </div>
        )}
        <div className="card-h"><Icon name="bot" size={18} /><h3>Mail assistant</h3><span className="small muted">{mail ? 'talking about the open mail' : 'ask anything about your mailbox'}</span><div className="grow" />{chat.length > 0 && <Btn size="xs" kind="ghost" onClick={() => { setChat([]); setDraft(null); }}>Clear chat</Btn>}</div>
        <div className="pane-scroll col" style={{ padding: 14, gap: 10 }}>
          {!chat.length && <div className="muted small">Examples: “Summarize this mail”, “Reply that the material will be dispatched tomorrow”, “Show enquiries from last 3 days”, “Send the Godrej RFQ to Manisha for quotation”.</div>}
          {chat.map((m, i) => <div key={i} className={'msg ' + (m.role === 'user' ? 'user' : 'bot')}>{m.content}{m.steps?.length ? <div className="small muted" style={{ marginTop: 6 }}>{m.steps.join(' · ')}</div> : null}</div>)}
          {thinking && <div className="msg bot"><Spinner /></div>}
          {draft && <DraftCard draft={draft} replyTo={mail} onDiscard={() => setDraft(null)} onSent={() => { setDraft(null); setChat((c) => [...c, { role: 'assistant', content: '✅ Mail sent.' }]); }} />}
          <div ref={chatEnd} />
        </div>
        <div style={{ padding: 10, borderTop: '1px solid var(--line-2)' }}>
          <div className="row wrap mb" style={{ gap: 6 }}>{quick.map((x) => <Btn key={x} size="xs" onClick={() => ask(x)}>{x}</Btn>)}</div>
          <form className="row" onSubmit={(e) => { e.preventDefault(); ask(); }}><input className="input" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Type a message… (English / ગુજરાતી / हिंदी)" /><Btn kind="primary" icon="send" busy={thinking}>Send</Btn></form>
        </div>
      </div>
      {/* RIGHT: filters */}
      <div className="card pane">
        <div className="card-h"><Icon name="filter" size={16} /><h3>Filters</h3><div className="grow" /><Btn size="xs" kind="ghost" icon="plus" title="Add filter" onClick={() => setEditF({ name: '', query: '', color: '#1d4e89' })} /></div>
        <div className="pane-scroll" style={{ padding: 8 }}>
          <button className={'filter-btn' + (!filter ? ' on' : '')} onClick={() => setFilter(null)}><Icon name="inbox" size={15} />All mails</button>
          {filters.map((f) => (
            <div key={f.id} className="row gap-s">
              <button className={'filter-btn' + (filter?.id === f.id ? ' on' : '')} onClick={() => setFilter(f)}><span className="sw" style={{ background: f.color }} />{f.name}</button>
              <Btn size="xs" kind="ghost" icon="edit" onClick={() => setEditF(f)} />
            </div>
          ))}
          <div className="col mt" style={{ gap: 8, padding: '0 4px' }}>
            <div className="small bold muted">DATE</div>
            <Input type="date" value={from} onChange={setFrom} /><Input type="date" value={to} onChange={setTo} />
            <div className="row wrap" style={{ gap: 4 }}>
              <Btn size="xs" onClick={() => { setFrom(todayISO()); setTo(''); }}>Today</Btn><Btn size="xs" onClick={() => { setFrom(addDays(todayISO(), -7)); setTo(''); }}>7 days</Btn><Btn size="xs" onClick={() => { setFrom(addDays(todayISO(), -30)); setTo(''); }}>30 days</Btn><Btn size="xs" kind="ghost" onClick={() => { setFrom(''); setTo(''); }}>Clear</Btn>
            </div>
            <div className="small bold muted mt-s">CLIENT / SENDER</div>
            <form onSubmit={(e) => { e.preventDefault(); load(); }} className="col" style={{ gap: 6 }}><Input value={client} onChange={setClient} placeholder="name or email / domain" /><Btn size="sm" kind="primary">Apply</Btn></form>
          </div>
        </div>
      </div>
      {editF && (
        <Modal title={editF.id ? 'Edit filter' : 'New filter'} onClose={() => setEditF(null)} footer={<>{editF.id && <Btn kind="danger" onClick={async () => { await rec.remove('mail_filters', editF.id); setEditF(null); reloadFilters(); }}>Delete</Btn>}<div className="grow" /><Btn kind="primary" onClick={async () => { if (editF.id) await rec.update('mail_filters', editF.id, editF); else await rec.create('mail_filters', { ...editF, order: filters.length }); setEditF(null); reloadFilters(); }}>Save</Btn></>}>
          <div className="col">
            <Field label="Name"><Input value={editF.name} onChange={(v) => setEditF({ ...editF, name: v })} placeholder="e.g. Purchase" /></Field>
            <Field label="Gmail search" hint='e.g. subject:(purchase OR po) or from:@godrej.com or label:Purchase'><Input value={editF.query} onChange={(v) => setEditF({ ...editF, query: v })} /></Field>
            <Field label="Colour"><input type="color" value={editF.color} onChange={(e) => setEditF({ ...editF, color: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Inquiries({ filters }) {
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [from, setFrom] = useState(addDays(todayISO(), -30));
  const [to, setTo] = useState(todayISO());
  const [q, setQ] = useState('');
  const [scan, setScan] = useState(null);
  const [view, setView] = useState(null);
  const load = () => rec.list('inquiries', {}, 'desc').then(setRows);
  useEffect(() => { load(); }, []);
  const inqFilter = filters.find((f) => /inquir|enquir/i.test(f.name)) || DEFAULT_FILTERS[0];
  const runScan = async () => {
    setScan({ done: 0, total: 0, found: 0 });
    try {
      const qy = `${inqFilter.query} after:${gdate(from)} before:${gdate(addDays(to, 1))}`;
      const r = await api('/api/mail/list?' + new URLSearchParams({ q: qy, mailbox: 'ALL', limit: '100' }));
      const known = new Set(rows.map((x) => x.messageId || String(x.uid)));
      const todo = r.items.filter((m) => !known.has(m.messageId || String(m.uid)));
      setScan({ done: 0, total: todo.length, found: 0 });
      let found = 0;
      for (let i = 0; i < todo.length; i++) {
        const m = todo[i];
        try {
          const full = await api(`/api/mail/message?uid=${m.uid}&mailbox=ALL`);
          const text = `Subject: ${full.subject}\nFrom: ${full.from.map((f) => `${f.name} <${f.address}>`).join(', ')}\nDate: ${full.date}\nAttachments: ${full.attachments.map((a) => a.filename).join(', ')}\n\n${(full.text || full.html?.replace(/<[^>]+>/g, ' ') || '').slice(0, 8000)}`;
          const ai = await api('/api/ai/extract', { method: 'POST', body: { kind: 'inquiry', text } });
          if (ai.isInquiry) {
            await rec.create('inquiries', { date: isNaN(new Date(full.date)) ? todayISO() : new Date(full.date).toISOString().slice(0, 10), uid: m.uid, messageId: full.messageId || m.messageId, subject: full.subject, fromName: full.from[0]?.name, fromEmail: full.from[0]?.address, company: ai.company, contactPerson: ai.contactPerson || full.from[0]?.name, phone: ai.phone, items: ai.items || [], summary: ai.summary, attachments: full.attachments.map((a) => a.filename), status: 'New' });
            found++;
          }
        } catch (e) { if (/OpenAI|key/i.test(e.message)) { toast(e.message, 'err'); break; } }
        setScan({ done: i + 1, total: todo.length, found });
      }
      toast(`Scan done: ${found} new inquiries`, 'ok'); load();
    } catch (e) { toast(e.message, 'err'); }
    setScan(null);
  };
  if (!rows) return <Spinner />;
  const inRange = rows.filter((r) => (!from || r.date >= from) && (!to || r.date <= to) && (!q || `${r.company} ${r.fromName} ${r.fromEmail} ${r.subject}`.toLowerCase().includes(q.toLowerCase())));
  const byParty = Object.entries(inRange.reduce((m, r) => { const k = r.company || r.fromName || r.fromEmail; m[k] = (m[k] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]);
  return (
    <div className="col gap-l">
      <div className="row wrap">
        <Field label="From"><Input type="date" value={from} onChange={setFrom} /></Field><Field label="To"><Input type="date" value={to} onChange={setTo} /></Field>
        <div className="grow" />
        <Btn kind="amber" icon="sparkle" busy={!!scan} onClick={runScan}>Scan mails for new inquiries</Btn>
      </div>
      {scan && <div className="notice blue">Reading inquiry mails with AI… {scan.done}/{scan.total} checked · {scan.found} inquiries found<div className="bar mt-s"><i style={{ width: (scan.total ? (scan.done / scan.total) * 100 : 5) + '%' }} /></div></div>}
      <div className="grid g4">
        <Stat label="Inquiries in period" value={inRange.length} tone="amber" />
        <Stat label="Parties" value={byParty.length} />
        <Stat label="Items asked" value={inRange.reduce((a, r) => a + (r.items?.length || 0), 0)} tone="violet" />
        <Stat label="Quoted" value={inRange.filter((r) => r.status === 'Quoted').length} sub={`${inRange.filter((r) => r.status === 'New').length} still new`} tone="green" />
      </div>
      <div className="grid" style={{ gridTemplateColumns: '1fr 300px' }}>
        <Card title="Inquiry register" actions={<div className="row"><SearchBox value={q} onChange={setQ} style={{ width: 220 }} /><Btn size="sm" icon="download" onClick={() => exportTable('inquiries.xlsx', 'Inquiries', [{ label: 'Date', value: (r) => dmy(r.date) }, { key: 'company', label: 'Company', width: 30 }, { key: 'contactPerson', label: 'Contact' }, { key: 'fromEmail', label: 'Email', width: 28 }, { key: 'phone', label: 'Phone' }, { key: 'subject', label: 'Subject', width: 40 }, { label: 'Items', width: 60, value: (r) => (r.items || []).map((i) => `${i.description}${i.qty ? ' x' + i.qty : ''}`).join('; ') }, { key: 'status', label: 'Status' }], inRange)}>Export</Btn></div>} flush>
          <DataTable rows={inRange} onRowClick={setView} columns={[
            { key: 'date', label: 'Date', render: (r) => dmy(r.date) },
            { key: 'company', label: 'From', render: (r) => <div><b>{r.company || r.fromName}</b><div className="small muted">{r.fromEmail}</div></div> },
            { key: 'subject', label: 'Subject', render: (r) => <span className="small">{r.subject}</span> },
            { key: 'items', label: 'Items', num: true, render: (r) => r.items?.length || 0 },
            { key: 'status', label: 'Status', render: (r) => <Badge tone={r.status === 'Quoted' ? 'green' : r.status === 'Closed' ? '' : 'amber'}>{r.status || 'New'}</Badge> },
          ]} />
        </Card>
        <Card title="By party" flush>
          {byParty.slice(0, 25).map(([k, n]) => <div key={k} className="list-item row"><span className="grow small">{k}</span><b>{n}</b></div>)}
          {!byParty.length && <div className="empty">No inquiries in this period</div>}
        </Card>
      </div>
      {view && (
        <Modal size="wide" title={view.subject} onClose={() => setView(null)} footer={<><Select value={view.status || 'New'} onChange={async (v) => { await rec.update('inquiries', view.id, { status: v }); setView({ ...view, status: v }); load(); }} options={['New', 'Quoted', 'Closed']} /><div className="grow" /><Btn kind="danger" icon="trash" onClick={async () => { await rec.remove('inquiries', view.id); setView(null); load(); }}>Delete</Btn></>}>
          <div className="grid g3 mb"><div><div className="small muted">Company</div><b>{view.company}</b></div><div><div className="small muted">Contact</div><b>{view.contactPerson}</b><div className="small">{view.phone}</div></div><div><div className="small muted">Email</div><b>{view.fromEmail}</b></div></div>
          <div className="notice blue mb">{view.summary}</div>
          <table className="tbl"><thead><tr><th>#</th><th>Item</th><th>Size</th><th className="num">Qty</th><th>UOM</th></tr></thead>
            <tbody>{(view.items || []).map((i, k) => <tr key={k}><td>{k + 1}</td><td>{i.description}</td><td>{i.size}</td><td className="num">{i.qty}</td><td>{i.uom}</td></tr>)}</tbody></table>
          {view.attachments?.length > 0 && <div className="small mt">Attachments: {view.attachments.join(', ')}</div>}
        </Modal>
      )}
    </div>
  );
}

function Contacts() {
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => rec.list('mail_contacts').then(setRows);
  useEffect(() => { load(); }, []);
  const collect = async () => {
    setBusy(true);
    try {
      const r = await api('/api/mail/list?' + new URLSearchParams({ q: 'newer_than:90d -from:me', mailbox: 'ALL', limit: '200' }));
      const map = new Map((rows || []).map((c) => [c.email?.toLowerCase(), { ...c }]));
      for (const m of r.items) for (const f of m.from) {
        const e = (f.address || '').toLowerCase();
        if (!e || /no-?reply|mailer-daemon|notification/i.test(e)) continue;
        const c = map.get(e) || { email: e, name: f.name, domain: e.split('@')[1], count: 0, lastDate: '' };
        c.name = c.name || f.name; c.count = (c.count || 0) + 1;
        const d = new Date(m.date).toISOString().slice(0, 10); if (d > (c.lastDate || '')) c.lastDate = d;
        map.set(e, c);
      }
      const res = await rec.bulk('mail_contacts', [...map.values()], { upsertKey: 'email' });
      toast(`Contacts: ${res.inserted} new, ${res.updated} updated`, 'ok'); load();
    } catch (e) { toast(e.message, 'err'); }
    setBusy(false);
  };
  if (!rows) return <Spinner />;
  const view = rows.filter((r) => !q || `${r.name} ${r.email} ${r.company} ${r.phone}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Card title={`All contacts (${rows.length})`} actions={<div className="row"><SearchBox value={q} onChange={setQ} style={{ width: 240 }} /><Btn size="sm" icon="download" onClick={() => exportTable('mail-contacts.xlsx', 'Contacts', [{ key: 'name', label: 'Name', width: 26 }, { key: 'email', label: 'Email', width: 32 }, { key: 'company', label: 'Company', width: 28 }, { key: 'phone', label: 'Phone' }, { key: 'count', label: 'Mails' }, { label: 'Last mail', value: (r) => dmy(r.lastDate) }], view)}>Export</Btn><Btn size="sm" kind="primary" icon="refresh" busy={busy} onClick={collect}>Collect from mails (90 days)</Btn></div>} flush>
      <DataTable rows={view} initialSort={{ key: 'count', dir: 'desc' }} columns={[
        { key: 'name', label: 'Name', render: (r) => <b>{r.name || '—'}</b> }, { key: 'email', label: 'Email' }, { key: 'domain', label: 'Domain', render: (r) => <span className="muted small">{r.domain}</span> },
        { key: 'company', label: 'Company', render: (r) => <input className="cell" defaultValue={r.company || ''} placeholder="add" onBlur={(e) => e.target.value !== (r.company || '') && rec.update('mail_contacts', r.id, { company: e.target.value })} /> },
        { key: 'phone', label: 'Phone', render: (r) => <input className="cell" defaultValue={r.phone || ''} placeholder="add" onBlur={(e) => e.target.value !== (r.phone || '') && rec.update('mail_contacts', r.id, { phone: e.target.value })} /> },
        { key: 'count', label: 'Mails', num: true }, { key: 'lastDate', label: 'Last mail', render: (r) => dmy(r.lastDate) },
      ]} />
    </Card>
  );
}

export default function MailPage() {
  const [tab, setTab] = useState('box');
  const [filters, reloadFilters] = useFilters();
  return (
    <Guard module="mail">
      <Tabs value={tab} onChange={setTab} tabs={[{ key: 'box', label: 'Mailbox & assistant', icon: 'mail' }, { key: 'inq', label: 'Inquiries', icon: 'quote' }, { key: 'contacts', label: 'All contacts', icon: 'user' }]} />
      {!filters ? <Spinner /> : tab === 'box' ? <Mailbox filters={filters} reloadFilters={reloadFilters} /> : tab === 'inq' ? <Inquiries filters={filters} /> : <Contacts />}
    </Guard>
  );
}
