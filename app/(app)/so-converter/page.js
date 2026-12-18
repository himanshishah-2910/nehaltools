'use client';
import { useEffect, useMemo, useState } from 'react';
import { Guard } from '@/components/Shell';
import { api, rec, getSettings, saveSetting } from '@/lib/client/api';
import { sheetText, downloadMiracle, downloadMiracleZip } from '@/lib/client/excel';
import { Btn, Card, Check, DataTable, FileDrop, Num, Tabs, Badge, useLoad, useToast, SearchBox, Field } from '@/components/ui';
import Icon from '@/components/Icon';
import { norm, toISO, dmy, inr, todayISO } from '@/lib/shared/format';

const UOM = { NOS: 'Nos.', NO: 'Nos.', 'NOS.': 'Nos.', PCS: 'Nos.', KGS: 'Kgs.', KG: 'Kgs.', SET: 'Set.', SETS: 'Set.', MTR: 'Mtr.' };

function calc(it) {
  const qty = Number(it.qty) || 0;
  const mrp = it.mrp === '' || it.mrp === null || it.mrp === undefined ? null : Number(it.mrp);
  const disc = it.discount === '' || it.discount === null || it.discount === undefined ? null : Number(it.discount);
  let rate = it.rate === '' || it.rate === null || it.rate === undefined ? null : Number(it.rate);
  if (rate === null && mrp !== null) rate = +(mrp * (1 - (disc || 0) / 100)).toFixed(4);
  const value = rate !== null && qty ? +(qty * rate).toFixed(2) : null;
  const gst = it.gst === '' || it.gst === null || it.gst === undefined ? null : Number(it.gst);
  const gstAmount = value !== null && gst !== null ? +((value * gst) / 100).toFixed(2) : null;
  return { ...it, calcRate: rate, value, gstAmount };
}

function normalize(order, products, opts, sourceFile, source) {
  const pmap = new Map(products.map((p) => [norm(p.name), p]));
  const items = (order.items || []).map((it, i) => {
    const code = String(it.item || '').trim().replace(/\.$/, '');
    const p = pmap.get(norm(code));
    const uom = UOM[String(it.unit || it.uom || 'NOS').toUpperCase().replace(/\s/g, '')] || it.uom || it.unit || 'Nos.';
    return {
      sr: i + 1, item: code, description: it.description || '', uom, qty: it.qty ?? null,
      mrp: it.mrp ?? it.rate ?? (opts.fillMrp && p?.salesRate ? p.salesRate : null),
      discount: it.discount ?? null, rate: null,
      gst: it.gst ?? (opts.gst === '' ? null : opts.gst),
      inMaster: !!p,
    };
  });
  return { ...order, items, sourceFile, source, date: toISO(order.date) || todayISO() };
}

function OrderCard({ o, onChange, discounts }) {
  const items = o.items.map(calc);
  const total = items.reduce((a, i) => a + (i.value || 0), 0);
  const notInMaster = items.filter((i) => !i.inMaster).length;
  const disc = discounts.find((d) => norm(d.party).slice(0, 8) && norm(o.party).startsWith(norm(d.party).slice(0, 8)));
  const set = (idx, k, v) => onChange({ ...o, items: o.items.map((it, i) => (i === idx ? { ...it, [k]: v, ...(k === 'mrp' || k === 'discount' ? { rate: null } : {}) } : it)) });
  const status = /OK/i.test(o.status) ? 'green' : /PENDING/i.test(o.status) ? 'amber' : 'blue';
  return (
    <Card title={
      <div className="row wrap" style={{ gap: 8 }}>
        <h3 className="mono" style={{ fontSize: 14 }}>{o.orderNo || 'Order'}</h3>
        <b>{o.party}</b>
        {o.status && <Badge tone={status}>{o.status}</Badge>}
        <span className="muted small">{dmy(o.date)} · PO {o.poNo || '—'} · {items.length} items{o.source === 'ai' ? ' · read by AI' : ''}</span>
      </div>}
      actions={<Btn icon="download" kind="amber" size="sm" onClick={() => downloadMiracle({ ...o, items })}>Download Excel</Btn>} flush>
      {(notInMaster > 0 || disc) && (
        <div className="row wrap" style={{ padding: '8px 16px', gap: 8, borderBottom: '1px solid var(--line-2)' }}>
          {notInMaster > 0 && <Badge tone="orange">{notInMaster} item(s) not in Product Master — check code</Badge>}
          {disc && <Badge tone="violet">Discount master: {(disc.rules || []).map((r) => `${r.brand} ${r.pct ?? ''}% ${r.mode || ''}`).join(' · ')}</Badge>}
        </div>
      )}
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>Sr.</th><th>Miracle item</th><th>Product description</th><th>UOM</th><th className="num">Qty.</th><th className="num">MRP</th><th className="num">Disc %</th><th className="num">Rate</th><th className="num">Value ₹</th><th className="num">GST %</th><th className="num">GST amt</th></tr></thead>
          <tbody>
            {items.map((it, i) => (
              <tr key={i}>
                <td>{i + 1}</td>
                <td style={{ minWidth: 170 }}><div className="row gap-s">{it.inMaster ? <Icon name="check" size={14} style={{ color: 'var(--green)' }} /> : <Icon name="warn" size={14} style={{ color: 'var(--orange)' }} />}<input className="cell mono" value={it.item} onChange={(e) => set(i, 'item', e.target.value)} /></div></td>
                <td style={{ minWidth: 220 }}><input className="cell" value={it.description} onChange={(e) => set(i, 'description', e.target.value)} /></td>
                <td style={{ width: 70 }}><input className="cell" value={it.uom} onChange={(e) => set(i, 'uom', e.target.value)} /></td>
                <td className="num" style={{ width: 80 }}><input className="cell num" value={it.qty ?? ''} onChange={(e) => set(i, 'qty', e.target.value)} /></td>
                <td className="num" style={{ width: 90 }}><input className="cell num" value={it.mrp ?? ''} placeholder="—" onChange={(e) => set(i, 'mrp', e.target.value)} /></td>
                <td className="num" style={{ width: 70 }}><input className="cell num" value={it.discount ?? ''} placeholder="—" onChange={(e) => set(i, 'discount', e.target.value)} /></td>
                <td className="num" style={{ width: 90 }}><input className="cell num" value={it.rate ?? (it.calcRate ?? '')} placeholder="—" onChange={(e) => set(i, 'rate', e.target.value)} /></td>
                <td className="num">{it.value !== null ? inr(it.value) : <span className="muted">—</span>}</td>
                <td className="num" style={{ width: 60 }}><input className="cell num" value={it.gst ?? ''} onChange={(e) => set(i, 'gst', e.target.value)} /></td>
                <td className="num">{it.gstAmount !== null ? inr(it.gstAmount) : <span className="muted">—</span>}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><td colSpan={4}>Total</td><td className="num">{items.reduce((a, i) => a + (Number(i.qty) || 0), 0)}</td><td colSpan={3} /><td className="num">{total ? inr(total) : '—'}</td><td /><td className="num">{total ? inr(items.reduce((a, i) => a + (i.gstAmount || 0), 0)) : '—'}</td></tr></tfoot>
        </table>
      </div>
    </Card>
  );
}

function Convert() {
  const toast = useToast();
  const [opts, setOpts] = useState({ fillMrp: true, gst: 18 });
  const [orders, setOrders] = useState([]);
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState([]);
  const [products, setProducts] = useState([]);
  const [discounts, setDiscounts] = useState([]);
  useEffect(() => {
    rec.list('products').then(setProducts).catch(() => {});
    rec.list('discounts').then(setDiscounts).catch(() => {});
    getSettings().then((s) => s.so && setOpts((o) => ({ ...o, ...s.so })));
  }, []);
  const handle = async (files) => {
    setBusy(true);
    const found = [];
    for (const f of files) {
      try {
        let res = [], source = 'parser';
        if (/\.pdf$/i.test(f.name)) {
          const fd = new FormData(); fd.append('file', f); fd.append('kind', 'so');
          const r = await api('/api/parse', { method: 'POST', form: fd });
          res = r.orders;
          if (!res.length) {
            setLog((l) => [...l, `${f.name}: not the standard SO layout — reading with AI…`]);
            res = (await api('/api/so/ai', { method: 'POST', body: { text: r.text } })).orders; source = 'ai';
          }
        } else {
          const text = await sheetText(f);
          setLog((l) => [...l, `${f.name}: Excel file — reading with AI…`]);
          res = (await api('/api/so/ai', { method: 'POST', body: { text } })).orders; source = 'ai';
        }
        const norm = res.map((o) => normalize(o, products, opts, f.name, source));
        found.push(...norm);
        setLog((l) => [...l, `${f.name}: ${norm.length} order(s), ${norm.reduce((a, o) => a + o.items.length, 0)} items`]);
      } catch (e) {
        toast(f.name + ': ' + e.message, 'err');
        setLog((l) => [...l, `${f.name}: ERROR ${e.message}`]);
      }
    }
    if (found.length) {
      setOrders((o) => [...found, ...o]);
      try { await rec.bulk('so_conversions', found.map((o) => ({ ...o, convertedAt: new Date().toISOString() }))); } catch {}
      toast(`${found.length} order(s) converted`, 'ok');
    }
    setBusy(false);
  };
  const saveOpts = (o) => { setOpts(o); saveSetting('so', o).catch(() => {}); };
  return (
    <div className="col gap-l">
      <div className="grid" style={{ gridTemplateColumns: '1fr 320px' }}>
        <FileDrop accept=".pdf,.xls,.xlsx,.csv" multiple onFiles={handle} busy={busy} title="Drop Sales Order / Purchase Order PDF or Excel" sub="One PDF can have many orders — each order becomes its own Miracle Excel. Standard Miracle SO PDFs are read instantly; other formats are read by AI." />
        <Card title="Conversion options">
          <div className="col">
            <Check label="Fill MRP from Product Master (when rate not in order)" checked={opts.fillMrp} onChange={(v) => saveOpts({ ...opts, fillMrp: v })} />
            <Field label="Default GST %" hint="(blank = leave empty)"><Num value={opts.gst} onChange={(v) => saveOpts({ ...opts, gst: v })} /></Field>
            <div className="muted small">Empty values stay empty in the Excel. You can edit any cell below before downloading.</div>
          </div>
        </Card>
      </div>
      {log.length > 0 && <div className="notice blue small">{log.slice(-6).map((l, i) => <div key={i}>{l}</div>)}</div>}
      {orders.length > 0 && (
        <div className="row between">
          <h3 style={{ margin: 0 }}>Converted orders ({orders.length})</h3>
          <div className="row"><Btn onClick={() => setOrders([])}>Clear</Btn><Btn icon="download" kind="primary" onClick={() => downloadMiracleZip(orders.map((o) => ({ ...o, items: o.items.map(calc) })))}>Download all (ZIP)</Btn></div>
        </div>
      )}
      {orders.map((o, i) => <OrderCard key={i + (o.orderNo || '')} o={o} discounts={discounts} onChange={(n) => setOrders((all) => all.map((x, j) => (j === i ? n : x)))} />)}
    </div>
  );
}

function History() {
  const { data, reload } = useLoad(() => rec.list('so_conversions', {}, 'desc'), []);
  const [q, setQ] = useState('');
  const rows = useMemo(() => (data || []).filter((r) => !q || `${r.orderNo} ${r.party} ${r.poNo}`.toLowerCase().includes(q.toLowerCase())), [data, q]);
  return (
    <Card title="Conversion history" actions={<SearchBox value={q} onChange={setQ} style={{ width: 260 }} />} flush>
      <DataTable rows={rows} columns={[
        { key: 'convertedAt', label: 'Converted', render: (r) => new Date(r.convertedAt || r._created).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }) },
        { key: 'orderNo', label: 'Order No', render: (r) => <span className="mono">{r.orderNo}</span> },
        { key: 'date', label: 'Date', render: (r) => dmy(r.date) },
        { key: 'party', label: 'Party' },
        { key: 'poNo', label: 'P.O. No' },
        { key: 'status', label: 'Status', render: (r) => r.status && <Badge tone={/OK/i.test(r.status) ? 'green' : 'amber'}>{r.status}</Badge> },
        { key: 'n', label: 'Items', num: true, render: (r) => r.items?.length },
        { key: 'sourceFile', label: 'File', render: (r) => <span className="small muted">{r.sourceFile}</span> },
        { key: 'x', label: '', sort: false, render: (r) => <div className="row gap-s"><Btn size="xs" icon="download" onClick={() => downloadMiracle({ ...r, items: r.items.map(calc) })}>Excel</Btn><Btn size="xs" kind="ghost danger" icon="trash" onClick={async () => { if (confirm('Remove from history?')) { await rec.remove('so_conversions', r.id); reload(); } }} /></div> },
      ]} />
    </Card>
  );
}

export default function SOPage() {
  const [tab, setTab] = useState('convert');
  return (
    <Guard module="so">
      <Tabs value={tab} onChange={setTab} tabs={[{ key: 'convert', label: 'Convert', icon: 'convert' }, { key: 'history', label: 'History', icon: 'clock' }]} />
      {tab === 'convert' ? <Convert /> : <History />}
    </Guard>
  );
}
