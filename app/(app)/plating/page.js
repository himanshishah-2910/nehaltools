'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Guard, useMe } from '@/components/Shell';
import { api, rec, openPrint } from '@/lib/client/api';
import { Btn, Card, DataTable, Field, FileDrop, Input, Num, Modal, Select, Stat, Tabs, Badge, Textarea, SearchBox, Seg, useToast, Spinner } from '@/components/ui';
import { dmy, inr, todayISO, toISO, norm } from '@/lib/shared/format';
import { fyOf, invoiceTotals } from '@/lib/shared/invoice';

const kg = (o) => (o.items || []).reduce((a, i) => a + Number(i.qty || 0), 0);
const recKg = (o) => (o.receipts || []).reduce((a, r) => a + Number(r.qty || 0), 0);
function poStatus(o) {
  if (o.status === 'Closed') return 'Closed';
  const r = recKg(o), s = kg(o);
  if (!r) return 'Out';
  if (r + 0.001 < s) return 'Partly received';
  return (o.receipts || []).every((x) => x.verified) ? 'Closed' : 'Received – check bill';
}
const ST_TONE = { Out: 'orange', 'Partly received': 'amber', 'Received – check bill': 'blue', Closed: 'green' };

function nextNo(list, field, prefix, fy) {
  let max = 0;
  for (const x of list) { const m = String(x[field] || '').match(/(\d+)\s*\/\s*\d{2}-\d{2}/); if (m) max = Math.max(max, Number(m[1])); }
  return `${prefix}${max + 1}/${fy}`;
}

// ---------------- Plating orders ----------------
function OrderForm({ o, orders, vendors, onClose, onSaved }) {
  const toast = useToast();
  const { user } = useMe();
  const [f, setF] = useState(() => ({ date: todayISO(), poNo: nextNo(orders, 'poNo', 'PO.', fyOf(todayISO())), orderBy: user.name.toUpperCase(), items: [{ product: 'NUT BOLT PLATING WHITE', material: '', qty: '', unit: 'KGS', rate: '' }], ...o }));
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const setIt = (i, k, v) => setF((x) => ({ ...x, items: x.items.map((it, j) => (j === i ? { ...it, [k]: v } : it)) }));
  const save = async () => {
    if (!f.vendor) return toast('Select the plating vendor', 'err');
    if (!f.items.some((i) => Number(i.qty) > 0)) return toast('Enter quantity', 'err');
    const data = { ...f, items: f.items.filter((i) => i.product || i.qty) };
    data.amount = data.items.reduce((a, i) => a + Number(i.qty || 0) * Number(i.rate || 0), 0);
    if (f.id) await rec.update('plating_orders', f.id, data); else await rec.create('plating_orders', { ...data, receipts: [] });
    if (!vendors.some((v) => norm(v.name) === norm(f.vendor))) await rec.create('plating_vendors', { name: f.vendor, city: f.vendorCity || '' });
    toast('Saved', 'ok'); onSaved();
  };
  return (
    <Modal size="wide" title={f.id ? 'Edit plating order ' + f.poNo : 'New plating OUT entry'} onClose={onClose} footer={<>{f.id && <Btn kind="danger" icon="trash" onClick={async () => { if (confirm('Delete this entry?')) { await rec.remove('plating_orders', f.id); onSaved(); } }}>Delete</Btn>}<div className="grow" /><Btn onClick={onClose}>Cancel</Btn><Btn kind="primary" onClick={save}>Save</Btn></>}>
      <datalist id="pl-vendors">{vendors.map((v) => <option key={v.id} value={v.name} />)}</datalist>
      <div className="grid g4">
        <Field label="PO / Challan No."><Input value={f.poNo} onChange={(v) => set('poNo', v)} /></Field>
        <Field label="Date"><Input type="date" value={f.date} onChange={(v) => set('date', v)} /></Field>
        <Field label="Plating vendor" style={{ gridColumn: 'span 2' }}><Input list="pl-vendors" value={f.vendor} onChange={(v) => { const vd = vendors.find((x) => x.name === v); setF((x) => ({ ...x, vendor: v, vendorCity: vd?.city || x.vendorCity, items: x.items.map((it) => ({ ...it, rate: it.rate || vd?.rate || '' })) })); }} /></Field>
        <Field label="Vendor city"><Input value={f.vendorCity} onChange={(v) => set('vendorCity', v)} /></Field>
        <Field label="Order by"><Input value={f.orderBy} onChange={(v) => set('orderBy', v)} /></Field>
        <Field label="Order approval"><Input value={f.approval} onChange={(v) => set('approval', v)} /></Field>
        <Field label="Expected back"><Input type="date" value={f.expectedDate} onChange={(v) => set('expectedDate', v)} /></Field>
      </div>
      <table className="tbl mt">
        <thead><tr><th>#</th><th>Process / product</th><th>Material sent (screws, bolts…)</th><th className="num">Qty</th><th>Unit</th><th className="num">Rate ₹ / unit</th><th className="num">Amount</th><th /></tr></thead>
        <tbody>
          {f.items.map((it, i) => (
            <tr key={i}>
              <td>{i + 1}</td>
              <td><input className="cell" value={it.product} onChange={(e) => setIt(i, 'product', e.target.value)} /></td>
              <td><input className="cell" value={it.material} placeholder="e.g. 10 kg screw M6, 5 kg bolt M10" onChange={(e) => setIt(i, 'material', e.target.value)} /></td>
              <td><input className="cell num" value={it.qty} onChange={(e) => setIt(i, 'qty', e.target.value)} /></td>
              <td style={{ width: 80 }}><input className="cell" value={it.unit} onChange={(e) => setIt(i, 'unit', e.target.value)} /></td>
              <td><input className="cell num" value={it.rate} onChange={(e) => setIt(i, 'rate', e.target.value)} /></td>
              <td className="num">{inr(Number(it.qty || 0) * Number(it.rate || 0))}</td>
              <td><Btn size="xs" kind="ghost" icon="x" onClick={() => setF((x) => ({ ...x, items: x.items.filter((_, j) => j !== i) }))} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <Btn size="sm" icon="plus" className="mt-s" onClick={() => setF((x) => ({ ...x, items: [...x.items, { product: 'NUT BOLT PLATING WHITE', qty: '', unit: 'KGS', rate: x.items[0]?.rate || '' }] }))}>Add line</Btn>
      <Field label="Notes" style={{ marginTop: 12 }}><Input value={f.notes} onChange={(v) => set('notes', v)} /></Field>
    </Modal>
  );
}

function ReceiveModal({ o, onClose, onSaved }) {
  const toast = useToast();
  const { user } = useMe();
  const pending = Math.max(0, kg(o) - recKg(o));
  const rate = Number(o.items?.[0]?.rate || 0);
  const [r, setR] = useState({ date: todayISO(), qty: +pending.toFixed(2), billNo: '', billAmount: '', rate, remarks: '' });
  const expected = Number(r.qty || 0) * Number(r.rate || 0);
  const diff = r.billAmount !== '' ? Number(r.billAmount) - expected : 0;
  const save = async (verify) => {
    if (!Number(r.qty)) return toast('Enter received quantity', 'err');
    const receipt = { ...r, qty: Number(r.qty), billAmount: r.billAmount === '' ? null : Number(r.billAmount), expected, receivedBy: user.name, ...(verify ? { verified: true, verifiedBy: user.name, verifiedAt: new Date().toISOString() } : {}) };
    const receipts = [...(o.receipts || []), receipt];
    const upd = { receipts };
    const next = { ...o, receipts };
    upd.status = poStatus(next);
    await rec.update('plating_orders', o.id, upd);
    toast(verify ? 'Received and bill OK' : 'Receipt saved — check the bill later', 'ok'); onSaved();
  };
  return (
    <Modal title={`Receive back — ${o.poNo} · ${o.vendor}`} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn onClick={() => save(false)}>Save receipt</Btn><Btn kind="primary" icon="check" onClick={() => save(true)}>Save & bill OK</Btn></>}>
      <div className="notice blue mb">Sent {inr(kg(o), 2)} {o.items?.[0]?.unit || 'KGS'} · already received {inr(recKg(o), 2)} · pending <b>{inr(pending, 2)}</b></div>
      <div className="grid g3">
        <Field label="Received date"><Input type="date" value={r.date} onChange={(v) => setR({ ...r, date: v })} /></Field>
        <Field label="Qty received (kg)"><Num value={r.qty} onChange={(v) => setR({ ...r, qty: v })} /></Field>
        <Field label="Rate ₹/kg"><Num value={r.rate} onChange={(v) => setR({ ...r, rate: v })} /></Field>
        <Field label="Vendor bill no."><Input value={r.billNo} onChange={(v) => setR({ ...r, billNo: v })} /></Field>
        <Field label="Bill amount ₹" hint="(before GST)"><Num value={r.billAmount} onChange={(v) => setR({ ...r, billAmount: v })} /></Field>
        <Field label="Expected ₹"><Input value={inr(expected)} disabled /></Field>
      </div>
      {r.billAmount !== '' && Math.abs(diff) > 0.5 && <div className="notice red mt">Bill differs from expected by ₹ {inr(diff)} — check rate / weight before OK.</div>}
      {r.billAmount !== '' && Math.abs(diff) <= 0.5 && <div className="notice green mt">Bill matches the expected amount.</div>}
      <Field label="Remarks (shortage, rejection…)" style={{ marginTop: 12 }}><Input value={r.remarks} onChange={(v) => setR({ ...r, remarks: v })} /></Field>
    </Modal>
  );
}

function Orders({ orders, vendors, reload }) {
  const { company } = useMe();
  const toast = useToast();
  const [view, setView] = useState('open');
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null);
  const [recv, setRecv] = useState(null);
  const [detail, setDetail] = useState(null);
  const [busy, setBusy] = useState(false);
  const rows = orders.map((o) => ({ ...o, st: poStatus(o), sent: kg(o), got: recKg(o) }))
    .filter((o) => (view === 'all' || (view === 'open' ? o.st !== 'Closed' : view === 'check' ? o.st === 'Received – check bill' : o.st === 'Closed')) && (!q || `${o.poNo} ${o.vendor} ${o.items?.map((i) => i.material).join(' ')}`.toLowerCase().includes(q.toLowerCase())));
  const totalOut = orders.reduce((a, o) => a + kg(o), 0), totalIn = orders.reduce((a, o) => a + recKg(o), 0);
  const importPdf = async ([f]) => {
    if (!f) return;
    setBusy(true);
    try {
      const fd = new FormData(); fd.append('file', f); fd.append('kind', 'so');
      const r = await api('/api/parse', { method: 'POST', form: fd });
      const list = r.orders.filter((o) => !orders.some((x) => x.poNo === o.orderNo)).map((o) => ({
        poNo: o.orderNo, date: toISO(o.date), vendor: o.party, vendorCity: o.city, orderBy: o.orderBy || '', approval: o.approval || '', receipts: [],
        items: o.items.map((i) => ({ product: [i.item, i.description].filter(Boolean).join(' '), qty: i.qty, unit: i.unit || 'KGS', rate: vendors.find((v) => norm(v.name) === norm(o.party))?.rate || '' })),
      }));
      if (list.length) await rec.bulk('plating_orders', list);
      const newV = [...new Set(list.map((l) => l.vendor))].filter((v) => !vendors.some((x) => norm(x.name) === norm(v)));
      if (newV.length) await rec.bulk('plating_vendors', newV.map((n) => ({ name: n, city: list.find((l) => l.vendor === n)?.vendorCity || '' })));
      toast(`${list.length} plating order(s) added from PDF (${r.orders.length - list.length} already existed)`, 'ok');
      reload();
    } catch (e) { toast(e.message, 'err'); }
    setBusy(false);
  };
  const verify = async (o, idx) => {
    const receipts = o.receipts.map((r, i) => (i === idx ? { ...r, verified: true, verifiedAt: new Date().toISOString() } : r));
    await rec.update('plating_orders', o.id, { receipts, status: poStatus({ ...o, receipts }) }); setDetail(null); reload();
  };
  return (
    <div className="col gap-l">
      <div className="grid g4">
        <Stat label="Total sent (OUT)" value={inr(totalOut, 1) + ' kg'} sub={`${orders.length} orders`} tone="orange" />
        <Stat label="Total received (IN)" value={inr(totalIn, 1) + ' kg'} tone="green" />
        <Stat label="Still with vendors" value={inr(Math.max(0, totalOut - totalIn), 1) + ' kg'} sub={`${orders.filter((o) => poStatus(o) !== 'Closed').length} open`} tone="red" />
        <Stat label="Bills to check" value={orders.filter((o) => (o.receipts || []).some((r) => !r.verified)).length} tone="blue" onClick={() => setView('check')} />
      </div>
      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <FileDrop accept=".pdf" onFiles={importPdf} busy={busy} title="Import plating PO PDF (from Miracle)" sub="Each PURCHASE ORDER page becomes an OUT entry" />
        <div className="card" style={{ display: 'grid', placeItems: 'center', padding: 20 }}><Btn kind="primary" icon="plus" onClick={() => setEdit({})}>New OUT entry (manual)</Btn><div className="muted small mt-s">e.g. today 10 kg screws, 5 kg bolts to Balaji Electroplating</div></div>
      </div>
      <Card title={<Seg value={view} onChange={setView} options={[{ value: 'open', label: 'Open' }, { value: 'check', label: 'Bill check' }, { value: 'closed', label: 'Closed' }, { value: 'all', label: 'All' }]} />} actions={<SearchBox value={q} onChange={setQ} style={{ width: 240 }} />} flush>
        <DataTable rows={rows} initialSort={{ key: 'date', dir: 'desc' }} onRowClick={setDetail} columns={[
          { key: 'poNo', label: 'PO No', render: (o) => <span className="mono">{o.poNo}</span> },
          { key: 'date', label: 'Date', render: (o) => dmy(o.date) },
          { key: 'vendor', label: 'Vendor', render: (o) => <b>{o.vendor}</b> },
          { key: 'mat', label: 'Material / process', sort: false, render: (o) => <span className="small">{(o.items || []).map((i) => [i.material, i.product].filter(Boolean).join(' – ')).join('; ')}</span> },
          { key: 'sent', label: 'OUT kg', num: true, render: (o) => inr(o.sent, 2) },
          { key: 'got', label: 'IN kg', num: true, render: (o) => inr(o.got, 2) },
          { key: 'pend', label: 'Pending kg', num: true, sortValue: (o) => o.sent - o.got, render: (o) => <b>{inr(Math.max(0, o.sent - o.got), 2)}</b> },
          { key: 'orderBy', label: 'By' },
          { key: 'st', label: 'Status', render: (o) => <Badge tone={ST_TONE[o.st]}>{o.st}</Badge> },
          { key: 'x', label: '', sort: false, render: (o) => <div className="row gap-s" onClick={(e) => e.stopPropagation()}>
            {o.st !== 'Closed' && o.sent - o.got > 0.001 && <Btn size="xs" kind="primary" onClick={() => setRecv(o)}>Receive</Btn>}
            <Btn size="xs" icon="print" title="Print slip" onClick={() => openPrint('plating-po', { o, company })} />
          </div> },
        ]} />
      </Card>
      {detail && (
        <Modal size="wide" title={`${detail.poNo} — ${detail.vendor}`} onClose={() => setDetail(null)} footer={<><Btn icon="edit" onClick={() => { setEdit(detail); setDetail(null); }}>Edit</Btn><Btn icon="print" onClick={() => openPrint('plating-po', { o: detail, company })}>Print slip</Btn><div className="grow" />{poStatus(detail) !== 'Closed' && <Btn kind="primary" onClick={() => { setRecv(detail); setDetail(null); }}>Receive</Btn>}</>}>
          <div className="grid g4 mb">
            <Stat label="Sent" value={inr(kg(detail), 2) + ' kg'} tone="orange" /><Stat label="Received" value={inr(recKg(detail), 2) + ' kg'} tone="green" />
            <Stat label="Pending" value={inr(Math.max(0, kg(detail) - recKg(detail)), 2) + ' kg'} tone="red" /><Stat label="Status" value={<span style={{ fontSize: 16 }}>{poStatus(detail)}</span>} tone="blue" />
          </div>
          <h4 style={{ margin: '4px 0 8px' }}>Receipts (IN)</h4>
          <table className="tbl">
            <thead><tr><th>Date</th><th className="num">Qty kg</th><th>Bill no</th><th className="num">Bill ₹</th><th className="num">Expected ₹</th><th>Remarks</th><th>Bill check</th></tr></thead>
            <tbody>{(detail.receipts || []).map((r, i) => (
              <tr key={i} className={r.billAmount && Math.abs(r.billAmount - r.expected) > 0.5 ? 'row-red' : ''}><td>{dmy(r.date)}</td><td className="num">{inr(r.qty, 2)}</td><td>{r.billNo}</td><td className="num">{r.billAmount ? inr(r.billAmount) : '—'}</td><td className="num">{inr(r.expected)}</td><td>{r.remarks}</td>
                <td>{r.verified ? <Badge tone="green">OK · {r.verifiedBy || ''}</Badge> : <Btn size="xs" kind="primary" icon="check" onClick={() => verify(detail, i)}>Bill OK</Btn>}</td></tr>
            ))}{!(detail.receipts || []).length && <tr><td colSpan={7} className="muted">Nothing received yet</td></tr>}</tbody>
          </table>
        </Modal>
      )}
      {edit && <OrderForm o={edit} orders={orders} vendors={vendors} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
      {recv && <ReceiveModal o={recv} onClose={() => setRecv(null)} onSaved={() => { setRecv(null); reload(); }} />}
    </div>
  );
}

function Vendors({ vendors, orders, reload }) {
  const [edit, setEdit] = useState(null);
  const rows = vendors.map((v) => { const os = orders.filter((o) => norm(o.vendor) === norm(v.name)); return { ...v, n: os.length, out: os.reduce((a, o) => a + kg(o), 0), in: os.reduce((a, o) => a + recKg(o), 0) }; });
  return (
    <Card title="Plating vendors" actions={<Btn size="sm" kind="primary" icon="plus" onClick={() => setEdit({})}>Add vendor</Btn>} flush>
      <DataTable rows={rows} onRowClick={setEdit} columns={[
        { key: 'name', label: 'Vendor', render: (v) => <b>{v.name}</b> }, { key: 'city', label: 'City' }, { key: 'phone', label: 'Phone' }, { key: 'process', label: 'Process' },
        { key: 'rate', label: 'Rate ₹/kg', num: true }, { key: 'n', label: 'Orders', num: true }, { key: 'out', label: 'OUT kg', num: true, render: (v) => inr(v.out, 1) }, { key: 'in', label: 'IN kg', num: true, render: (v) => inr(v.in, 1) },
        { key: 'p', label: 'Pending kg', num: true, sortValue: (v) => v.out - v.in, render: (v) => <b>{inr(Math.max(0, v.out - v.in), 1)}</b> },
      ]} />
      {edit && (
        <Modal title={edit.id ? 'Edit vendor' : 'New vendor'} onClose={() => setEdit(null)} footer={<>{edit.id && <Btn kind="danger" onClick={async () => { await rec.remove('plating_vendors', edit.id); setEdit(null); reload(); }}>Delete</Btn>}<div className="grow" /><Btn kind="primary" onClick={async () => { if (edit.id) await rec.update('plating_vendors', edit.id, edit); else await rec.create('plating_vendors', edit); setEdit(null); reload(); }}>Save</Btn></>}>
          <div className="grid g2">
            <Field label="Name"><Input value={edit.name} onChange={(v) => setEdit({ ...edit, name: v })} /></Field><Field label="City"><Input value={edit.city} onChange={(v) => setEdit({ ...edit, city: v })} /></Field>
            <Field label="Phone"><Input value={edit.phone} onChange={(v) => setEdit({ ...edit, phone: v })} /></Field><Field label="Process (e.g. Plating White)"><Input value={edit.process} onChange={(v) => setEdit({ ...edit, process: v })} /></Field>
            <Field label="Default rate ₹/kg"><Num value={edit.rate} onChange={(v) => setEdit({ ...edit, rate: v })} /></Field><Field label="GSTIN"><Input value={edit.gstin} onChange={(v) => setEdit({ ...edit, gstin: v })} /></Field>
          </div>
        </Modal>
      )}
    </Card>
  );
}

// ---------------- Labels (item labels for packets) ----------------
function Labels() {
  const toast = useToast();
  const { company } = useMe();
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => { rec.list('label_sets', {}, 'desc').then((l) => l[0]?.rows && setRows((x) => (x.length ? x : l[0].rows))).catch(() => {}); }, []);
  const fromPdf = async ([f]) => {
    if (!f) return;
    setBusy(true);
    try {
      const fd = new FormData(); fd.append('file', f); fd.append('kind', 'so');
      const r = await api('/api/parse', { method: 'POST', form: fd });
      const list = r.orders.flatMap((o) => o.items.map((i) => ({ party: o.party, itNo: i.sr, item: i.item, note: i.description, qty: i.qty, perPcsWeight: '', weight: '' })));
      setRows((x) => [...x, ...list]);
      toast(`${list.length} labels from ${r.orders.length} order(s)`, 'ok');
    } catch (e) { toast(e.message, 'err'); }
    setBusy(false);
  };
  const set = (i, k, v) => setRows((x) => x.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <div className="col gap-l">
      <div className="grid g2">
        <FileDrop accept=".pdf" onFiles={fromPdf} busy={busy} title="Make labels from Sales Order PDF" sub="One label per item: party, IT.NO, item, qty, weights, mobile" />
        <div className="card" style={{ display: 'grid', placeItems: 'center', padding: 20 }}><div className="row"><Btn icon="plus" onClick={() => setRows((x) => [...x, { party: '', itNo: x.length + 1, item: '', qty: '' }])}>Add label manually</Btn><Btn kind="primary" icon="print" disabled={!rows.length} onClick={() => openPrint('labels', { rows, company })}>Print {rows.length} labels</Btn></div></div>
      </div>
      <Card title={`Labels (${rows.length})`} actions={rows.length > 0 && <Btn size="sm" onClick={() => setRows([])}>Clear</Btn>} flush>
        <table className="tbl"><thead><tr><th>Party</th><th>IT.NO</th><th>Item</th><th>Note</th><th className="num">Qty</th><th className="num">Per pcs weight</th><th className="num">Weight</th><th /></tr></thead>
          <tbody>{rows.map((r, i) => (
            <tr key={i}>{['party', 'itNo', 'item', 'note', 'qty', 'perPcsWeight', 'weight'].map((k) => <td key={k}><input className={'cell' + (['qty', 'perPcsWeight', 'weight'].includes(k) ? ' num' : '')} value={r[k] ?? ''} onChange={(e) => set(i, k, e.target.value)} /></td>)}
              <td><Btn size="xs" kind="ghost" icon="x" onClick={() => setRows((x) => x.filter((_, j) => j !== i))} /></td></tr>
          ))}</tbody></table>
        {!rows.length && <div className="empty">Upload a Sales Order PDF or add labels manually</div>}
      </Card>
    </div>
  );
}

// ---------------- Invoices & stickers ----------------
function InvoiceForm({ inv, invoices, onClose, onSaved }) {
  const toast = useToast();
  const { user, company } = useMe();
  const [clients, setClients] = useState([]);
  const [products, setProducts] = useState([]);
  useEffect(() => { rec.list('clients').then(setClients); rec.list('products').then(setProducts); }, []);
  const [f, setF] = useState(() => ({ invoiceNo: nextNo(invoices, 'invoiceNo', 'N/', fyOf(todayISO())), date: todayISO(), paymentDays: 45, preparedBy: user.name.toUpperCase(), items: [{ item: '', description: '', hsn: '7318', gst: 18, qty: '', unit: 'NOS', rate: '', disc: 0 }], ...inv }));
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const setIt = (i, k, v) => setF((x) => ({ ...x, items: x.items.map((it, j) => (j === i ? { ...it, [k]: v } : it)) }));
  const t = invoiceTotals(f, (company?.gstin || '24').slice(0, 2));
  const pickParty = (name) => { const c = clients.find((x) => x.name === name); setF((x) => ({ ...x, party: name, gstin: c?.gstin || x.gstin, address: c?.address || x.address, city: c?.city || x.city, phone: c?.phone || x.phone, paymentDays: c?.creditDays || x.paymentDays })); };
  const pickItem = (i, name) => { const p = products.find((x) => x.name === name); setF((x) => ({ ...x, items: x.items.map((it, j) => (j === i ? { ...it, item: name, rate: it.rate || p?.salesRate || '', hsn: p?.hsn || it.hsn, gst: p?.gst ?? it.gst } : it)) })); };
  const save = async (print) => {
    if (!f.party) return toast('Party is required', 'err');
    const data = { ...f, items: t.items.filter((i) => i.item), total: t.total };
    const saved = f.id ? await rec.update('invoices', f.id, data) : await rec.create('invoices', data);
    toast('Invoice saved', 'ok');
    if (print) openPrint('invoice', { inv: saved, company });
    onSaved();
  };
  return (
    <Modal size="xwide" title={f.id ? 'Invoice ' + f.invoiceNo : 'New tax invoice'} onClose={onClose} footer={<><div className="grow" /><b className="num">Bill amount ₹ {inr(t.total)}</b><Btn onClick={() => save(false)}>Save</Btn><Btn kind="primary" icon="print" onClick={() => save(true)}>Save & print</Btn></>}>
      <datalist id="inv-clients">{clients.map((c) => <option key={c.id} value={c.name} />)}</datalist>
      <datalist id="inv-products">{products.map((p) => <option key={p.id} value={p.name} />)}</datalist>
      <div className="grid g4">
        <Field label="Invoice No"><Input value={f.invoiceNo} onChange={(v) => set('invoiceNo', v)} /></Field>
        <Field label="Date"><Input type="date" value={f.date} onChange={(v) => set('date', v)} /></Field>
        <Field label="P.O. No"><Input value={f.poNo} onChange={(v) => set('poNo', v)} /></Field>
        <Field label="P.O. date"><Input type="date" value={f.poDate} onChange={(v) => set('poDate', v)} /></Field>
        <Field label="Billed to (party)" style={{ gridColumn: 'span 2' }}><Input list="inv-clients" value={f.party} onChange={(v) => pickParty(v)} /></Field>
        <Field label="GSTIN"><Input value={f.gstin} onChange={(v) => set('gstin', v)} /></Field>
        <Field label="Payment (days)"><Num value={f.paymentDays} onChange={(v) => set('paymentDays', v)} /></Field>
        <Field label="Address" style={{ gridColumn: 'span 2' }}><Input value={f.address} onChange={(v) => set('address', v)} /></Field>
        <Field label="City / PIN"><Input value={f.city} onChange={(v) => set('city', v)} /></Field>
        <Field label="Mobile"><Input value={f.phone} onChange={(v) => set('phone', v)} /></Field>
      </div>
      <table className="tbl mt">
        <thead><tr><th>#</th><th>Product</th><th>Description / customer code</th><th>HSN</th><th className="num">GST%</th><th className="num">Qty</th><th>Unit</th><th className="num">Rate</th><th className="num">Disc%</th><th className="num">Amount</th><th /></tr></thead>
        <tbody>{t.items.map((it, i) => (
          <tr key={i}><td>{i + 1}</td>
            <td style={{ minWidth: 160 }}><input className="cell mono" list="inv-products" value={it.item} onChange={(e) => pickItem(i, e.target.value)} /></td>
            <td style={{ minWidth: 200 }}><input className="cell" value={it.description} onChange={(e) => setIt(i, 'description', e.target.value)} /></td>
            <td style={{ width: 70 }}><input className="cell" value={it.hsn} onChange={(e) => setIt(i, 'hsn', e.target.value)} /></td>
            <td style={{ width: 60 }}><input className="cell num" value={it.gst} onChange={(e) => setIt(i, 'gst', e.target.value)} /></td>
            <td style={{ width: 80 }}><input className="cell num" value={it.qty} onChange={(e) => setIt(i, 'qty', e.target.value)} /></td>
            <td style={{ width: 60 }}><input className="cell" value={it.unit} onChange={(e) => setIt(i, 'unit', e.target.value)} /></td>
            <td style={{ width: 90 }}><input className="cell num" value={it.rate} onChange={(e) => setIt(i, 'rate', e.target.value)} /></td>
            <td style={{ width: 60 }}><input className="cell num" value={it.disc} onChange={(e) => setIt(i, 'disc', e.target.value)} /></td>
            <td className="num">{inr(it.amount)}</td>
            <td><Btn size="xs" kind="ghost" icon="x" onClick={() => setF((x) => ({ ...x, items: x.items.filter((_, j) => j !== i) }))} /></td></tr>
        ))}</tbody>
        <tfoot><tr><td colSpan={5}>Sub total</td><td className="num">{t.qty}</td><td colSpan={3} /><td className="num">{inr(t.sub)}</td><td /></tr></tfoot>
      </table>
      <div className="row mt-s"><Btn size="sm" icon="plus" onClick={() => setF((x) => ({ ...x, items: [...x.items, { item: '', hsn: '7318', gst: 18, qty: '', unit: 'NOS', rate: '', disc: 0 }] }))}>Add item</Btn><div className="grow" />
        <div className="small" style={{ textAlign: 'right' }}>{t.inter ? <>IGST ₹ {inr(t.igst)}</> : <>CGST ₹ {inr(t.cgst)} · SGST ₹ {inr(t.sgst)}</>} · Round off {inr(t.roundOff)}<br /><b>{t.words}</b></div></div>
      <div className="grid g3 mt">
        <Field label="Packed by"><Input value={f.packedBy} onChange={(v) => set('packedBy', v)} /></Field>
        <Field label="Prepared by"><Input value={f.preparedBy} onChange={(v) => set('preparedBy', v)} /></Field>
        <Field label="Despatch"><Input value={f.despatch} onChange={(v) => set('despatch', v)} /></Field>
      </div>
    </Modal>
  );
}

function Stickers() {
  const toast = useToast();
  const { company } = useMe();
  const [invoices, setInvoices] = useState(null);
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState(null);
  const load = () => rec.list('invoices', {}, 'desc').then(setInvoices);
  useEffect(() => { load(); }, []);
  const addFromInvoice = (inv) => setRows((x) => [...x, ...(inv.items || []).filter((i) => !/TRANSPORT|CHARGE|FREIGHT/i.test(i.item)).map((i) => ({ party: inv.party, billNo: inv.invoiceNo, poNo: inv.poNo, date: inv.date, itNo: i.sr, item: i.item, code: (i.description || '').match(/^\(([^)]+)\)/)?.[1] || '', qty: i.qty }))]);
  const fromPdf = async ([f]) => {
    if (!f) return;
    setBusy(true);
    try {
      const fd = new FormData(); fd.append('file', f); fd.append('kind', 'invoice');
      const r = await api('/api/parse', { method: 'POST', form: fd });
      if (!r.invoices.length) throw new Error('No TAX INVOICE pages found in this PDF');
      const fresh = r.invoices.filter((iv) => !invoices.some((x) => x.invoiceNo === iv.invoiceNo)).map((iv) => ({ ...iv, date: toISO(iv.date), poDate: toISO(iv.poDate), total: iv.billAmount, items: iv.items.map((i) => ({ ...i })) }));
      if (fresh.length) await rec.bulk('invoices', fresh);
      r.invoices.forEach((iv) => addFromInvoice({ ...iv, date: toISO(iv.date) }));
      toast(`${r.invoices.length} invoice(s) read — stickers ready`, 'ok'); load();
    } catch (e) { toast(e.message, 'err'); }
    setBusy(false);
  };
  if (!invoices) return <Spinner />;
  return (
    <div className="col gap-l">
      <div className="grid g3">
        <FileDrop accept=".pdf" onFiles={fromPdf} busy={busy} title="Read invoice PDF → stickers" sub="Bill no, PO, date, items, qty" />
        <div className="card" style={{ display: 'grid', placeItems: 'center', padding: 20 }}><Btn kind="primary" icon="plus" onClick={() => setEdit({})}>Create new invoice</Btn><div className="muted small mt-s">Prints in the Nehal Tools tax-invoice format</div></div>
        <div className="card" style={{ display: 'grid', placeItems: 'center', padding: 20 }}><Btn kind="amber" icon="print" disabled={!rows.length} onClick={() => openPrint('stickers', { rows, company })}>Print {rows.length} stickers</Btn>{rows.length > 0 && <Btn size="sm" kind="ghost" onClick={() => setRows([])}>Clear stickers</Btn>}</div>
      </div>
      {rows.length > 0 && (
        <Card title={`Stickers (${rows.length})`} flush>
          <table className="tbl"><thead><tr><th>Party</th><th>Bill No</th><th>P.O. No</th><th>Date</th><th>IT.No</th><th>Customer code</th><th>Item</th><th className="num">Qty</th><th /></tr></thead>
            <tbody>{rows.map((r, i) => <tr key={i}>{['party', 'billNo', 'poNo', 'date', 'itNo', 'code', 'item', 'qty'].map((k) => <td key={k}><input className="cell" value={r[k] ?? ''} onChange={(e) => setRows((x) => x.map((y, j) => (j === i ? { ...y, [k]: e.target.value } : y)))} /></td>)}<td><Btn size="xs" kind="ghost" icon="x" onClick={() => setRows((x) => x.filter((_, j) => j !== i))} /></td></tr>)}</tbody></table>
        </Card>
      )}
      <Card title="Invoices" flush>
        <DataTable rows={invoices} onRowClick={setEdit} columns={[
          { key: 'invoiceNo', label: 'Invoice No', render: (v) => <span className="mono">{v.invoiceNo}</span> }, { key: 'date', label: 'Date', render: (v) => dmy(v.date) },
          { key: 'party', label: 'Party', render: (v) => <b>{v.party}</b> }, { key: 'poNo', label: 'P.O. No' }, { key: 'n', label: 'Items', num: true, render: (v) => v.items?.length },
          { key: 'total', label: 'Bill ₹', num: true, render: (v) => inr(v.total) },
          { key: 'x', label: '', sort: false, render: (v) => <div className="row gap-s" onClick={(e) => e.stopPropagation()}><Btn size="xs" icon="print" onClick={() => openPrint('invoice', { inv: v, company })}>Invoice</Btn><Btn size="xs" onClick={() => addFromInvoice(v)}>+ Stickers</Btn></div> },
        ]} />
      </Card>
      {edit && <InvoiceForm inv={edit} invoices={invoices} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
    </div>
  );
}

function Inner() {
  const sp = useSearchParams();
  const [tab, setTab] = useState(sp.get('tab') || 'orders');
  const [orders, setOrders] = useState(null);
  const [vendors, setVendors] = useState([]);
  const load = async () => { const [o, v] = await Promise.all([rec.list('plating_orders'), rec.list('plating_vendors')]); setOrders(o); setVendors(v); };
  useEffect(() => { load(); }, []);
  if (!orders) return <Spinner />;
  return (
    <>
      <Tabs value={tab} onChange={setTab} tabs={[{ key: 'orders', label: 'Plating OUT / IN', icon: 'plating' }, { key: 'vendors', label: 'Vendors', icon: 'user', count: vendors.length }, { key: 'labels', label: 'Labels', icon: 'tag' }, { key: 'stickers', label: 'Invoices & stickers', icon: 'print' }]} />
      {tab === 'orders' && <Orders orders={orders} vendors={vendors} reload={load} />}
      {tab === 'vendors' && <Vendors vendors={vendors} orders={orders} reload={load} />}
      {tab === 'labels' && <Labels />}
      {tab === 'stickers' && <Stickers />}
    </>
  );
}

export default function PlatingPage() {
  return <Guard module="plating"><Suspense><Inner /></Suspense></Guard>;
}
