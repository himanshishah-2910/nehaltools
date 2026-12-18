'use client';
import { useMemo, useState } from 'react';
import { rec } from '@/lib/client/api';
import { readSheets, exportTable } from '@/lib/client/excel';
import { Btn, Card, DataTable, Field, Input, Num, Modal, SearchBox, Tabs, useLoad, useToast, FileDrop, Textarea } from './ui';
import { inr } from '@/lib/shared/format';

const CLIENT_FIELDS = [
  ['name', 'Party / Account Name'], ['contact', 'Contact Person'], ['email', 'Email'], ['phone', 'Mobile / Phone'],
  ['city', 'City'], ['state', 'State'], ['gstin', 'GSTIN'], ['pan', 'PAN'], ['regType', 'Registration Type'], ['creditDays', 'Credit Days'],
];
const PRODUCT_FIELDS = [['name', 'Product Name (Miracle item)'], ['group', 'Group'], ['uom', 'UOM'], ['hsn', 'HSN'], ['gst', 'GST %'], ['purchRate', 'Purchase Rate'], ['salesRate', 'Sales Rate']];

function findHeader(rows, word) {
  return rows.findIndex((r) => r.some((c) => String(c || '').toLowerCase().includes(word)));
}

export async function parseMasterFile(file) {
  const sheets = await readSheets(file);
  const clients = [], products = [];
  for (const rows of Object.values(sheets)) {
    let h = findHeader(rows, 'account name');
    if (h >= 0) {
      const hdr = rows[h].map((c) => String(c || '').toLowerCase());
      const ix = (w) => hdr.findIndex((c) => c.includes(w));
      for (const r of rows.slice(h + 1)) {
        const name = String(r[ix('account name')] || '').trim();
        if (!name) continue;
        clients.push({ name, city: r[ix('city')] || '', state: r[ix('state')] || '', pan: r[ix('pan')] || '', gstin: r[ix('gstin')] || '', regType: r[ix('registration')] || '' });
      }
      continue;
    }
    h = findHeader(rows, 'product name');
    if (h >= 0) {
      const hdr = rows[h].map((c) => String(c || '').toLowerCase());
      const ix = (w) => hdr.findIndex((c) => c.includes(w));
      for (const r of rows.slice(h + 1)) {
        const name = String(r[ix('product name')] || '').trim();
        if (!name) continue;
        products.push({ name, group: r[ix('group')] || '', purchRate: Number(r[ix('purch')]) || null, salesRate: Number(r[ix('sales')]) || null });
      }
    }
  }
  return { clients, products };
}

function MasterTable({ coll, fields, title }) {
  const toast = useToast();
  const { data, reload } = useLoad(() => rec.list(coll), [coll]);
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState(false);
  const rows = useMemo(() => (data || []).filter((r) => !q || JSON.stringify(r).toLowerCase().includes(q.toLowerCase())), [data, q]);
  const save = async () => {
    if (!edit.name) return toast('Name is required', 'err');
    setBusy(true);
    try {
      if (edit.id) await rec.update(coll, edit.id, edit); else await rec.create(coll, edit);
      toast('Saved', 'ok'); setEdit(null); reload();
    } catch (e) { toast(e.message, 'err'); }
    setBusy(false);
  };
  const del = async (r) => { if (confirm('Delete ' + r.name + '?')) { await rec.remove(coll, r.id); reload(); } };
  const numKeys = ['creditDays', 'gst', 'purchRate', 'salesRate'];
  return (
    <Card title={`${title} (${data?.length ?? '…'})`} actions={
      <div className="row">
        <SearchBox value={q} onChange={setQ} style={{ width: 240 }} />
        <Btn icon="download" size="sm" onClick={() => exportTable(`${coll}.xlsx`, title, fields.map(([k, l]) => ({ key: k, label: l, width: k === 'name' ? 40 : 16 })), rows)}>Export</Btn>
        <Btn icon="plus" kind="primary" size="sm" onClick={() => setEdit({})}>Add</Btn>
      </div>} flush>
      <DataTable rows={rows} pageSize={30} onRowClick={(r) => setEdit(r)} columns={[
        ...fields.slice(0, 7).map(([k, l]) => ({ key: k, label: l, num: numKeys.includes(k), render: numKeys.includes(k) && k.includes('Rate') ? (r) => (r[k] ? inr(r[k]) : '') : undefined })),
        { key: '_a', label: '', sort: false, render: (r) => <Btn size="xs" kind="danger ghost" icon="trash" onClick={(e) => { e.stopPropagation(); del(r); }} /> },
      ]} />
      {edit && (
        <Modal title={edit.id ? 'Edit ' + edit.name : 'Add new'} onClose={() => setEdit(null)} footer={<><Btn onClick={() => setEdit(null)}>Cancel</Btn><Btn kind="primary" busy={busy} onClick={save}>Save</Btn></>}>
          <div className="grid g2">
            {fields.map(([k, l]) => (
              <Field key={k} label={l} style={k === 'name' ? { gridColumn: '1/-1' } : null}>
                {numKeys.includes(k) ? <Num value={edit[k]} onChange={(v) => setEdit({ ...edit, [k]: v })} /> : <Input value={edit[k]} onChange={(v) => setEdit({ ...edit, [k]: v })} />}
              </Field>
            ))}
            {coll === 'clients' && <Field label="Address" style={{ gridColumn: '1/-1' }}><Textarea value={edit.address} onChange={(v) => setEdit({ ...edit, address: v })} /></Field>}
          </div>
        </Modal>
      )}
    </Card>
  );
}

export default function Masters() {
  const [tab, setTab] = useState('clients');
  const [busy, setBusy] = useState(false);
  const [k, setK] = useState(0);
  const toast = useToast();
  const importFile = async ([file]) => {
    if (!file) return;
    setBusy(true);
    try {
      const { clients, products } = await parseMasterFile(file);
      if (clients.length) { const r = await rec.bulk('clients', clients, { upsertKey: 'name' }); toast(`Clients: ${r.inserted} added, ${r.updated} updated`, 'ok'); }
      if (products.length) { const r = await rec.bulk('products', products, { upsertKey: 'name' }); toast(`Products: ${r.inserted} added, ${r.updated} updated`, 'ok'); }
      if (!clients.length && !products.length) toast('No Client Master / Product Master sheet found in this file', 'err');
      setK((x) => x + 1);
    } catch (e) { toast(e.message, 'err'); }
    setBusy(false);
  };
  return (
    <div className="col">
      <FileDrop accept=".xls,.xlsx,.csv" onFiles={importFile} busy={busy} title="Import Client Master / Product Master from Miracle export" sub="Existing names are updated, new names are added. Email, credit days etc. you typed are kept." />
      <Tabs value={tab} onChange={setTab} tabs={[{ key: 'clients', label: 'Client Master', icon: 'user' }, { key: 'products', label: 'Product Master', icon: 'db' }]} />
      {tab === 'clients' ? <MasterTable key={'c' + k} coll="clients" fields={CLIENT_FIELDS} title="Client Master" /> : <MasterTable key={'p' + k} coll="products" fields={PRODUCT_FIELDS} title="Product Master" />}
    </div>
  );
}
