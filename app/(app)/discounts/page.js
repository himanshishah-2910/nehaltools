'use client';
import { useEffect, useMemo, useState } from 'react';
import { Guard } from '@/components/Shell';
import { rec } from '@/lib/client/api';
import { readSheets, exportTable } from '@/lib/client/excel';
import { Btn, Card, DataTable, Field, FileDrop, Input, Num, Modal, Select, Stat, Tabs, Badge, SearchBox, useToast, Spinner, Check, Textarea } from '@/components/ui';
import Icon from '@/components/Icon';
import { parseDiscountSheets } from '@/lib/shared/imports';
import { norm } from '@/lib/shared/format';

const Rule = ({ r }) => (
  <Badge tone={r.mode === 'ADDI' ? 'green' : r.mode === 'SHOW' ? 'blue' : 'violet'}>
    {r.brand}{r.tag ? ` ${r.tag}` : ''} {r.pct !== null && r.pct !== undefined ? r.pct + '%' : ''}{r.mode ? ' · ' + r.mode : ''}{r.entry ? ` · ${r.entry}` : ''}
  </Badge>
);

function Editor({ d, onClose, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState({ rules: [], ...d });
  const setR = (i, k, v) => setF((x) => ({ ...x, rules: x.rules.map((r, j) => (j === i ? { ...r, [k]: v } : r)) }));
  const save = async () => {
    if (!f.party) return toast('Party name required', 'err');
    const data = { ...f, party: f.party.toUpperCase(), rules: f.rules.filter((r) => r.brand) };
    if (f.id) await rec.update('discounts', f.id, data); else await rec.create('discounts', data);
    toast('Saved', 'ok'); onSaved();
  };
  return (
    <Modal size="wide" title={f.id ? f.party : 'New party discount'} onClose={onClose} footer={<>{f.id && <Btn kind="danger" icon="trash" onClick={async () => { if (confirm('Delete?')) { await rec.remove('discounts', f.id); onSaved(); } }}>Delete</Btn>}<div className="grow" /><Btn onClick={onClose}>Cancel</Btn><Btn kind="primary" onClick={save}>Save</Btn></>}>
      <div className="grid g3">
        <Field label="Party name" style={{ gridColumn: 'span 2' }}><Input value={f.party} onChange={(v) => setF({ ...f, party: v })} /></Field>
        <Field label="Contact person"><Input value={f.contact} onChange={(v) => setF({ ...f, contact: v })} /></Field>
      </div>
      <table className="tbl mt">
        <thead><tr><th>Brand / category</th><th>Old/New</th><th className="num">Discount %</th><th>Mode</th><th>Entry</th><th /></tr></thead>
        <tbody>{f.rules.map((r, i) => (
          <tr key={i}>
            <td><input className="cell" list="dc-brands" value={r.brand} onChange={(e) => setR(i, 'brand', e.target.value.toUpperCase())} /></td>
            <td style={{ width: 90 }}><select className="select sm" value={r.tag || ''} onChange={(e) => setR(i, 'tag', e.target.value)}><option value="">—</option><option>OLD</option><option>NEW</option></select></td>
            <td style={{ width: 100 }}><input className="cell num" value={r.pct ?? ''} onChange={(e) => setR(i, 'pct', e.target.value === '' ? null : Number(e.target.value))} /></td>
            <td style={{ width: 110 }}><select className="select sm" value={r.mode || ''} onChange={(e) => setR(i, 'mode', e.target.value)}><option value="">—</option><option>ADDI</option><option>SHOW</option></select></td>
            <td style={{ width: 90 }}><input className="cell" value={r.entry || ''} onChange={(e) => setR(i, 'entry', e.target.value)} /></td>
            <td><Btn size="xs" kind="ghost" icon="x" onClick={() => setF((x) => ({ ...x, rules: x.rules.filter((_, j) => j !== i) }))} /></td>
          </tr>
        ))}</tbody>
      </table>
      <datalist id="dc-brands">{['UNBRACO', 'SS', 'SS304', 'TVS', 'SWASTIK', 'PASWA', 'DRILL', 'ALLEN KEY', 'IMP HEX'].map((b) => <option key={b} value={b} />)}</datalist>
      <Btn size="sm" icon="plus" className="mt-s" onClick={() => setF((x) => ({ ...x, rules: [...x.rules, { brand: 'UNBRACO', pct: null, mode: 'ADDI', entry: 'U' }] }))}>Add discount line</Btn>
      <Field label="Notes / entry instructions" style={{ marginTop: 12 }}><Textarea value={f.notes} onChange={(v) => setF({ ...f, notes: v })} style={{ minHeight: 70 }} /></Field>
    </Modal>
  );
}

export default function DiscountsPage() {
  const toast = useToast();
  const [list, setList] = useState(null);
  const [q, setQ] = useState('');
  const [brand, setBrand] = useState('');
  const [edit, setEdit] = useState(null);
  const [tab, setTab] = useState('list');
  const [imp, setImp] = useState(null);
  const load = () => rec.list('discounts').then(setList);
  useEffect(() => { load(); }, []);
  const brands = useMemo(() => Array.from(new Set((list || []).flatMap((d) => (d.rules || []).map((r) => r.brand)))).sort(), [list]);
  if (!list) return <Guard module="discounts"><Spinner /></Guard>;
  const rows = list.filter((d) => (!q || norm(d.party).includes(norm(q)) || norm(d.notes).includes(norm(q))) && (!brand || (d.rules || []).some((r) => r.brand === brand)));
  const stat = (b) => { const v = list.flatMap((d) => d.rules || []).filter((r) => r.brand === b && r.pct != null).map((r) => r.pct); return v.length ? { min: Math.min(...v), max: Math.max(...v), avg: (v.reduce((a, x) => a + x, 0) / v.length).toFixed(1), n: v.length } : null; };
  const readFile = async ([f]) => {
    if (!f) return;
    const sheets = await readSheets(f);
    const parsed = parseDiscountSheets(sheets);
    if (!parsed.length) return toast('No PARTY NAME column found', 'err');
    setImp({ rows: parsed, replace: list.length === 0, file: f.name });
  };
  const doImport = async () => {
    await rec.bulk('discounts', imp.rows, imp.replace ? { replaceAll: true } : { upsertKey: 'party' });
    toast(`${imp.rows.length} parties imported`, 'ok'); setImp(null); setTab('list'); load();
  };
  const exact = q && rows.length > 0 && rows.length <= 3;
  return (
    <Guard module="discounts">
      <Tabs value={tab} onChange={setTab} tabs={[{ key: 'list', label: 'Party discounts', icon: 'tag', count: list.length }, { key: 'brands', label: 'By brand', icon: 'chart' }, { key: 'import', label: 'Import / replace Excel', icon: 'upload' }]} />
      {tab === 'list' && (
        <div className="col gap-l">
          <div className="card" style={{ padding: 18 }}>
            <div className="row"><Icon name="search" size={20} /><input className="input" style={{ height: 42, fontSize: 16 }} autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type party name to check discount…" /></div>
            {exact && <div className="col mt">{rows.map((d) => (
              <div key={d.id} className="row wrap" style={{ padding: 10, background: '#f6f8fb', borderRadius: 8 }}>
                <b style={{ fontSize: 15 }}>{d.party}</b>{(d.rules || []).map((r, i) => <Rule key={i} r={r} />)}{d.notes && <span className="small muted">— {d.notes}</span>}{d.contact && <Badge>{d.contact}</Badge>}
              </div>))}</div>}
          </div>
          <Card title="All parties" actions={<div className="row"><select className="select sm" style={{ width: 150 }} value={brand} onChange={(e) => setBrand(e.target.value)}><option value="">All brands</option>{brands.map((b) => <option key={b}>{b}</option>)}</select>
            <Btn size="sm" icon="download" onClick={() => exportTable('discounts.xlsx', 'Discounts', [{ key: 'party', label: 'PARTY NAME', width: 40 }, { label: 'DISCOUNT', width: 50, value: (d) => (d.rules || []).map((r) => r.raw || `${r.brand}(${r.pct ?? ''}%)${r.mode || ''}`).join(' | ') }, { key: 'entry', label: 'ENTRY' }, { key: 'notes', label: 'NOTES', width: 50 }, { key: 'contact', label: 'CONTACT' }, { key: 'list', label: 'LIST' }], rows)}>Export</Btn>
            <Btn size="sm" kind="primary" icon="plus" onClick={() => setEdit({ party: q.toUpperCase(), rules: [{ brand: 'UNBRACO', pct: null, mode: 'ADDI', entry: 'U' }] })}>Add party</Btn></div>} flush>
            <DataTable rows={rows} onRowClick={setEdit} pageSize={40} initialSort={{ key: 'party', dir: 'asc' }} columns={[
              { key: 'party', label: 'Party', render: (d) => <b>{d.party}</b> },
              { key: 'rules', label: 'Discounts', sort: false, render: (d) => <div className="row wrap" style={{ gap: 4 }}>{(d.rules || []).map((r, i) => <Rule key={i} r={r} />)}</div> },
              { key: 'entry', label: 'Entry' }, { key: 'notes', label: 'Notes', render: (d) => <span className="small">{d.notes}</span> }, { key: 'contact', label: 'Contact' },
              { key: 'list', label: 'List', render: (d) => <span className="small muted">{d.list}</span> },
            ]} />
          </Card>
        </div>
      )}
      {tab === 'brands' && (
        <div className="grid g4">
          {brands.map((b) => { const s = stat(b); return s && <Stat key={b} label={b} value={`${s.min}% – ${s.max}%`} sub={`avg ${s.avg}% · ${s.n} parties`} tone={b === 'UNBRACO' ? 'blue' : b.startsWith('SS') ? 'violet' : 'amber'} onClick={() => { setBrand(b); setTab('list'); }} />; })}
        </div>
      )}
      {tab === 'import' && (
        <div className="col">
          <FileDrop accept=".xls,.xlsx" onFiles={readFile} title="Upload the discount Excel (all sheets are read)" sub="PARTY NAME, DISCOUNT like UNBRACO(50 %)ADDI, ENTRY, notes and contact person" />
          {imp && <Card title={`${imp.rows.length} parties found in ${imp.file}`} actions={<div className="row"><Check label="Replace existing list" checked={imp.replace} onChange={(v) => setImp({ ...imp, replace: v })} /><Btn kind="primary" onClick={doImport}>Import</Btn></div>}>
            <div className="small muted">After import, the Excel is no longer needed — add, change or remove discounts here.</div></Card>}
        </div>
      )}
      {edit && <Editor d={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
    </Guard>
  );
}
