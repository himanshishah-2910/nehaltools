'use client';
import { useEffect, useMemo, useState } from 'react';
import { Guard, useMe } from '@/components/Shell';
import { api, rec, getSettings, saveSetting } from '@/lib/client/api';
import { sheetText, downloadMiracle, downloadMiracleZip } from '@/lib/client/excel';
import { Btn, Card, Check, FileDrop, Num, Badge, useToast, SearchBox, Field, Spinner } from '@/components/ui';
import Icon from '@/components/Icon';
import { norm, toISO, dmy, inr, todayISO } from '@/lib/shared/format';

const UOM = { NOS: 'Nos.', NO: 'Nos.', 'NOS.': 'Nos.', PCS: 'Nos.', KGS: 'Kgs.', KG: 'Kgs.', SET: 'Set.', SETS: 'Set.', MTR: 'Mtr.' };
const num = (v) => (v === '' || v === null || v === undefined || isNaN(Number(v)) ? null : Number(v));

// Value = Qty x (RATE if typed, else MRP less discount) — same as the Miracle sheet
function calc(it) {
  const qty = num(it.qty) || 0;
  const mrp = num(it.mrp), disc = num(it.discount), rate = num(it.rate);
  const eff = rate !== null ? rate : mrp !== null ? mrp * (1 - (disc || 0) / 100) : null;
  const value = eff !== null && qty ? +(qty * eff).toFixed(2) : null;
  const gst = num(it.gst);
  const gstAmount = value !== null && gst !== null ? +((value * gst) / 100).toFixed(2) : null;
  return { ...it, value, gstAmount };
}

function normalize(order, products, opts, sourceFile, source) {
  const pmap = new Map(products.map((p) => [norm(p.name), p]));
  const items = (order.items || []).map((it, i) => {
    const code = String(it.item || '').trim().replace(/\.$/, '');
    const p = pmap.get(norm(code));
    const uom = UOM[String(it.unit || it.uom || 'NOS').toUpperCase().replace(/\s/g, '')] || it.uom || it.unit || 'Nos.';
    const mrp = it.mrp ?? it.rate ?? (opts.fillMrp && p?.salesRate ? p.salesRate : null);
    return {
      sr: i + 1, item: code, description: it.description || '', uom, qty: it.qty ?? null,
      mrp, discount: it.discount ?? (mrp !== null ? 0 : null), rate: null,
      gst: it.gst ?? (opts.gst === '' ? null : opts.gst), inMaster: !!p,
    };
  });
  return { ...order, items, sourceFile, source, date: toISO(order.date) || todayISO(), convertedAt: new Date().toISOString() };
}

const COLS = [
  ['A', 'Sr.'], ['B', 'MIRACLE ITEM'], ['C', 'Product Description'], ['D', 'UOM'], ['F', 'Qty.'], ['G', 'MRP'],
  ['H', 'Discount'], ['J', 'RATE'], ['K', 'Value (₹)'], ['L', 'GST'], ['N', 'MRP'],
];

function ExcelPreview({ o, onChange, discounts }) {
  const items = o.items.map(calc);
  const set = (idx, k, v) => onChange({ ...o, items: o.items.map((it, i) => (i === idx ? { ...it, [k]: v } : it)) });
  const del = (idx) => onChange({ ...o, items: o.items.filter((_, i) => i !== idx) });
  const add = () => onChange({ ...o, items: [...o.items, { item: '', description: '', uom: 'Nos.', qty: null, mrp: null, discount: null, rate: null, gst: 18 }] });
  const notInMaster = items.filter((i) => i.inMaster === false).length;
  const disc = discounts.find((d) => norm(o.party).length > 5 && norm(o.party).startsWith(norm(d.party).slice(0, 8)));
  const tot = items.reduce((a, i) => ({ qty: a.qty + (num(i.qty) || 0), value: a.value + (i.value || 0), gst: a.gst + (i.gstAmount || 0) }), { qty: 0, value: 0, gst: 0 });
  const cell = (i, k, cls = '') => <input className={'xl-in ' + cls} value={items[i][k] ?? ''} onChange={(e) => set(i, k, e.target.value)} />;
  return (
    <div className="col">
      <div className="xl-info">
        <div><span>Order No</span><b className="mono">{o.orderNo || '—'}</b></div>
        <div><span>Date</span><b>{dmy(o.date)}</b></div>
        <div className="wide"><span>Party</span><b>{o.party || '—'}</b></div>
        <div><span>P.O. No</span><b>{o.poNo || '—'}</b></div>
        <div><span>Status</span>{o.status ? <Badge tone={/OK/i.test(o.status) ? 'green' : 'amber'}>{o.status}</Badge> : <b>—</b>}</div>
      </div>
      {(notInMaster > 0 || disc) && (
        <div className="row wrap" style={{ gap: 8 }}>
          {notInMaster > 0 && <Badge tone="orange"><Icon name="warn" size={12} /> {notInMaster} item code(s) not in Product Master — check MIRACLE ITEM</Badge>}
          {disc && <Badge tone="violet">Discount master: {(disc.rules || []).map((r) => `${r.brand} ${r.pct ?? ''}% ${r.mode || ''}`).join(' · ')}</Badge>}
        </div>
      )}
      <div className="xl-sheet">
        <div className="xl-tab">WORK</div><span className="small muted" style={{ marginLeft: 10 }}>Download has the same 2 sheets as your file: “MAIN ” (order as received) and “WORK” (Miracle import).</span>
        <div className="tbl-wrap">
          <table className="xl">
            <thead>
              <tr className="xl-letters"><th />{COLS.map(([l]) => <th key={l}>{l === 'D' ? 'D–E' : l === 'H' ? 'H–I' : l === 'L' ? 'L–M' : l}</th>)}<th /></tr>
              <tr>
                <th className="xl-rn">1</th>
                {COLS.map(([l, t]) => (l === 'L' ? <th key={l} colSpan={2}>GST</th> : <th key={l} rowSpan={2}>{t}</th>))}
                <th rowSpan={2} className="xl-x" />
              </tr>
              <tr><th className="xl-rn">2</th><th>%</th><th>Amount</th></tr>
            </thead>
            <tbody>
              {items.map((it, i) => (
                <tr key={i}>
                  <td className="xl-rn">{i + 3}</td>
                  <td className="c">{i + 1}</td>
                  <td style={{ minWidth: 150 }}>{cell(i, 'item', 'mono' + (it.inMaster === false ? ' warn' : ''))}</td>
                  <td style={{ minWidth: 230 }}>{cell(i, 'description')}</td>
                  <td style={{ width: 64 }}>{cell(i, 'uom')}</td>
                  <td style={{ width: 80 }}>{cell(i, 'qty', 'r')}</td>
                  <td style={{ width: 86 }}>{cell(i, 'mrp', 'r')}</td>
                  <td style={{ width: 70 }}>{cell(i, 'discount', 'r')}</td>
                  <td style={{ width: 80 }}>{cell(i, 'rate', 'r')}</td>
                  <td className="r">{it.value !== null ? inr(it.value) : ''}</td>
                  <td style={{ width: 54 }}>{cell(i, 'gst', 'r')}</td>
                  <td className="r">{it.gstAmount !== null ? inr(it.gstAmount) : ''}</td>
                  <td className="r muted">{it.mrp ?? ''}</td>
                  <td className="xl-x"><button title="Remove row" onClick={() => del(i)}>×</button></td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr><td className="xl-rn" /><td colSpan={4} className="r">Total</td><td className="r">{tot.qty}</td><td /><td /><td /><td className="r">{tot.value ? inr(tot.value) : ''}</td><td /><td className="r">{tot.gst ? inr(tot.gst) : ''}</td><td /><td /></tr>
            </tfoot>
          </table>
        </div>
      </div>
      <div className="row"><Btn size="sm" icon="plus" onClick={add}>Add row</Btn><span className="small muted">Blank cells stay blank in the Excel. RATE is left empty unless you type it (Miracle uses MRP − Discount).</span></div>
    </div>
  );
}

function SOInner() {
  const toast = useToast();
  const { company } = useMe();
  const [opts, setOpts] = useState({ fillMrp: true, gst: 18 });
  const [orders, setOrders] = useState(null);
  const [sel, setSel] = useState(null);
  const [draft, setDraft] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState([]);
  const [products, setProducts] = useState([]);
  const [discounts, setDiscounts] = useState([]);
  const [q, setQ] = useState('');
  const load = async (selectId) => {
    const list = await rec.list('so_conversions', {}, 'desc');
    setOrders(list);
    const pick = list.find((x) => x.id === selectId) || list[0] || null;
    setSel(pick?.id ?? null); setDraft(pick); setDirty(false);
  };
  useEffect(() => {
    load();
    rec.list('products').then(setProducts).catch(() => {});
    rec.list('discounts').then(setDiscounts).catch(() => {});
    getSettings().then((s) => s.so && setOpts((o) => ({ ...o, ...s.so })));
  }, []);
  const choose = (o) => {
    if (dirty && !confirm('You have unsaved changes in this order. Leave without saving?')) return;
    setSel(o.id); setDraft(o); setDirty(false);
  };
  const handle = async (files) => {
    setBusy(true); setLog([]);
    const found = [];
    for (const f of files) {
      try {
        let res = [], source = 'parser';
        if (/\.pdf$/i.test(f.name)) {
          const fd = new FormData(); fd.append('file', f); fd.append('kind', 'so');
          const r = await api('/api/parse', { method: 'POST', form: fd });
          res = r.orders;
          if (!res.length) {
            setLog((l) => [...l, `${f.name}: not the standard Miracle layout — reading with AI…`]);
            res = (await api('/api/so/ai', { method: 'POST', body: { text: r.text } })).orders; source = 'ai';
          }
        } else {
          setLog((l) => [...l, `${f.name}: Excel file — reading with AI…`]);
          res = (await api('/api/so/ai', { method: 'POST', body: { text: await sheetText(f) } })).orders; source = 'ai';
        }
        const list = res.map((o) => normalize(o, products, opts, f.name, source));
        found.push(...list);
        setLog((l) => [...l, `${f.name}: ${list.length} order(s), ${list.reduce((a, o) => a + o.items.length, 0)} items`]);
      } catch (e) {
        toast(f.name + ': ' + e.message, 'err');
        setLog((l) => [...l, `${f.name}: ERROR ${e.message}`]);
      }
    }
    if (found.length) {
      const r = await rec.bulk('so_conversions', found);
      toast(`${found.length} order(s) converted — check and download`, 'ok');
      await load(r.items?.[r.items.length - 1]?.id);
    }
    setBusy(false);
  };
  const save = async () => { await rec.update('so_conversions', draft.id, { items: draft.items.map(({ value, gstAmount, ...x }) => x) }); toast('Changes saved', 'ok'); setDirty(false); setOrders((l) => l.map((x) => (x.id === draft.id ? draft : x))); };
  const remove = async () => { if (confirm('Delete this converted order?')) { await rec.remove('so_conversions', draft.id); load(); } };
  const saveOpts = (o) => { setOpts(o); saveSetting('so', o).catch(() => {}); };
  const view = useMemo(() => (orders || []).filter((o) => !q || `${o.orderNo} ${o.party} ${o.poNo}`.toLowerCase().includes(q.toLowerCase())), [orders, q]);
  if (!orders) return <Spinner />;
  return (
    <div className="col gap-l">
      <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1fr) 300px' }}>
        <FileDrop accept=".pdf,.xls,.xlsx,.csv" multiple onFiles={handle} busy={busy} title="Drop Sales Order / Quotation / Purchase Order PDF or Excel" sub="Every order in the file becomes its own Miracle import sheet, shown below with all details filled in." />
        <Card title="Options">
          <div className="col">
            <Check label="Fill MRP from Product Master when the order has no rate" checked={opts.fillMrp} onChange={(v) => saveOpts({ ...opts, fillMrp: v })} />
            <Field label="Default GST %" hint="(blank = leave empty)"><Num value={opts.gst} onChange={(v) => saveOpts({ ...opts, gst: v })} /></Field>
          </div>
        </Card>
      </div>
      {log.length > 0 && <div className="notice blue small">{log.map((l, i) => <div key={i}>{l}</div>)}</div>}
      <div className="split" style={{ gridTemplateColumns: '290px minmax(0,1fr)' }}>
        <Card title={`Converted orders (${orders.length})`} actions={orders.length > 1 && <Btn size="xs" icon="download" title="Download all as ZIP" onClick={() => downloadMiracleZip(view.map((o) => ({ ...o, items: o.items.map(calc) })), company)}>All</Btn>} flush>
          <div style={{ padding: 8 }}><SearchBox value={q} onChange={setQ} placeholder="Order no, party…" /></div>
          <div style={{ maxHeight: 560, overflowY: 'auto' }}>
            {view.map((o) => (
              <div key={o.id} className={'list-item' + (sel === o.id ? ' on' : '')} onClick={() => choose(o)}>
                <div className="row"><b className="mono grow">{o.orderNo || 'Order'}</b><span className="small muted">{dmy(o.date)}</span></div>
                <div className="small" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{o.party}</div>
                <div className="small muted">{o.items?.length} items{o.status ? ' · ' + o.status : ''}{o.source === 'ai' ? ' · AI' : ''}</div>
              </div>
            ))}
            {!view.length && <div className="empty">No orders yet — upload a PDF above.</div>}
          </div>
        </Card>
        {draft ? (
          <Card title={<div className="row"><Icon name="file" size={17} /><h3>Miracle import sheet — {draft.orderNo}</h3>{dirty && <Badge tone="amber">unsaved</Badge>}</div>}
            actions={<div className="row"><Btn size="sm" kind="ghost danger" icon="trash" onClick={remove} />{dirty && <Btn size="sm" onClick={save}>Save changes</Btn>}<Btn size="sm" kind="amber" icon="download" onClick={() => downloadMiracle({ ...draft, items: draft.items.map(calc) }, company)}>Download Excel</Btn></div>}>
            <ExcelPreview o={draft} discounts={discounts} onChange={(n) => { setDraft(n); setDirty(true); }} />
          </Card>
        ) : <Card><div className="empty">Upload a PDF to see the Miracle sheet here.</div></Card>}
      </div>
    </div>
  );
}

export default function SOPage() {
  return <Guard module="so"><SOInner /></Guard>;
}
