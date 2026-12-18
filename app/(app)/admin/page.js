'use client';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMe } from '@/components/Shell';
import { api, getSettings, saveSetting } from '@/lib/client/api';
import { MODULES } from '@/lib/modules';
import { Btn, Card, Check, DataTable, Field, Input, Modal, Select, Tabs, Badge, useLoad, useToast, Textarea } from '@/components/ui';
import Masters from '@/components/Masters';
import Icon from '@/components/Icon';

const MOD_OPTS = MODULES;

function ModulePicker({ value = [], onChange }) {
  return (
    <div className="grid g2" style={{ gap: 8 }}>
      {MOD_OPTS.map((m) => (
        <Check key={m.key} label={m.name} checked={value.includes(m.key)} onChange={(c) => onChange(c ? [...value, m.key] : value.filter((x) => x !== m.key))} />
      ))}
    </div>
  );
}

function Users() {
  const toast = useToast();
  const { data, reload } = useLoad(() => api('/api/users'), []);
  const [edit, setEdit] = useState(null);
  const [role, setRole] = useState(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await api('/api/users', { method: 'POST', body: edit }); toast('User saved', 'ok'); setEdit(null); reload(); } catch (e) { toast(e.message, 'err'); }
    setBusy(false);
  };
  const saveRole = async () => {
    try { await api('/api/users', { method: 'POST', body: { action: 'role', ...role } }); toast('Role saved', 'ok'); setRole(null); reload(); } catch (e) { toast(e.message, 'err'); }
  };
  const roles = data?.roles || [];
  const modName = (k) => MODULES.find((m) => m.key === k)?.short || k;
  return (
    <div className="col gap-l">
      <Card title="Users" actions={<Btn icon="plus" kind="primary" size="sm" onClick={() => setEdit({ modules: [], active: true })}>Add user</Btn>} flush>
        <DataTable rows={data?.users || []} onRowClick={(u) => setEdit({ ...u, password: '' })} columns={[
          { key: 'username', label: 'User ID', render: (u) => <b>{u.username}</b> },
          { key: 'name', label: 'Name' },
          { key: 'role', label: 'Role', render: (u) => (u.is_admin ? <Badge tone="violet">Admin</Badge> : u.role || '—') },
          { key: 'modules', label: 'Extra modules', sort: false, render: (u) => (u.is_admin ? <span className="muted">All modules</span> : (u.modules || []).map((m) => <Badge key={m} tone="blue">{modName(m)}</Badge>)) },
          { key: 'active', label: 'Status', render: (u) => (u.active ? <Badge tone="green">Active</Badge> : <Badge tone="red">Disabled</Badge>) },
        ]} />
      </Card>
      <Card title="Roles (module access groups)" actions={<Btn icon="plus" size="sm" onClick={() => setRole({ name: '', modules: [] })}>Add role</Btn>} flush>
        <DataTable rows={roles} onRowClick={(r) => setRole(r)} columns={[
          { key: 'name', label: 'Role', render: (r) => <b>{r.name}</b> },
          { key: 'modules', label: 'Modules visible', sort: false, render: (r) => (r.modules || []).map((m) => <Badge key={m} tone="blue">{modName(m)}</Badge>) },
          { key: 'x', label: '', sort: false, render: (r) => <Btn size="xs" kind="danger ghost" icon="trash" onClick={async (e) => { e.stopPropagation(); if (confirm('Delete role ' + r.name + '?')) { await api('/api/users', { method: 'POST', body: { action: 'delete-role', id: r.id } }); reload(); } }} /> },
        ]} />
      </Card>
      {edit && (
        <Modal title={edit.id ? 'Edit user' : 'New user'} onClose={() => setEdit(null)} footer={<>
          {edit.id && <Btn kind="danger" icon="trash" onClick={async () => { if (confirm('Delete this user?')) { try { await api('/api/users', { method: 'POST', body: { action: 'delete', id: edit.id } }); setEdit(null); reload(); } catch (e) { toast(e.message, 'err'); } } }}>Delete</Btn>}
          <div className="grow" /><Btn onClick={() => setEdit(null)}>Cancel</Btn><Btn kind="primary" busy={busy} onClick={save}>Save</Btn></>}>
          <div className="grid g2">
            <Field label="User ID (login)"><Input value={edit.username} onChange={(v) => setEdit({ ...edit, username: v })} /></Field>
            <Field label="Full name"><Input value={edit.name} onChange={(v) => setEdit({ ...edit, name: v })} /></Field>
            <Field label={edit.id ? 'New password' : 'Password'} hint={edit.id ? '(leave blank to keep)' : ''}><Input type="password" value={edit.password} onChange={(v) => setEdit({ ...edit, password: v })} /></Field>
            <Field label="Role"><Select value={edit.role} onChange={(v) => setEdit({ ...edit, role: v })} placeholder="— none —" options={roles.map((r) => r.name)} /></Field>
          </div>
          <div className="row mt"><Check label="Administrator (sees everything, manages users & integrations)" checked={edit.is_admin} onChange={(v) => setEdit({ ...edit, is_admin: v })} /></div>
          <div className="row mt-s"><Check label="Active (can log in)" checked={edit.active !== false} onChange={(v) => setEdit({ ...edit, active: v })} /></div>
          {!edit.is_admin && (<><h4 style={{ margin: '18px 0 8px' }}>Extra modules for this user <span className="muted small">(on top of the role)</span></h4><ModulePicker value={edit.modules || []} onChange={(v) => setEdit({ ...edit, modules: v })} /></>)}
        </Modal>
      )}
      {role && (
        <Modal title={role.id ? 'Edit role' : 'New role'} onClose={() => setRole(null)} footer={<><Btn onClick={() => setRole(null)}>Cancel</Btn><Btn kind="primary" onClick={saveRole}>Save role</Btn></>}>
          <Field label="Role name"><Input value={role.name} onChange={(v) => setRole({ ...role, name: v })} disabled={!!role.id} /></Field>
          <h4 style={{ margin: '18px 0 8px' }}>Modules this role can see</h4>
          <ModulePicker value={role.modules || []} onChange={(v) => setRole({ ...role, modules: v })} />
        </Modal>
      )}
    </div>
  );
}

function Integrations() {
  const toast = useToast();
  const [s, setS] = useState(null);
  const [f, setF] = useState({ openai_key: '', gmail_app_password: '' });
  const [busy, setBusy] = useState('');
  useEffect(() => { getSettings().then((x) => { setS(x); setF({ openai_key: '', gmail_app_password: '', ai_model: x.ai_model || 'gpt-4o-mini', gmail_user: x.gmail_user || '', mail_from_name: x.mail_from_name || 'Nehal Tools' }); }); }, []);
  const save = async (keys) => {
    setBusy('save');
    try {
      for (const k of keys) if (!(['openai_key', 'gmail_app_password'].includes(k) && !f[k])) await saveSetting(k, f[k]);
      toast('Saved', 'ok');
      const x = await getSettings(); setS(x); setF((o) => ({ ...o, openai_key: '', gmail_app_password: '' }));
    } catch (e) { toast(e.message, 'err'); }
    setBusy('');
  };
  const test = async (what) => {
    setBusy(what);
    try {
      const r = await api(what === 'ai' ? '/api/ai/test' : '/api/mail/test', { method: 'POST' });
      toast(what === 'ai' ? `OpenAI OK (${r.model})` : `Gmail OK – ${r.user} can read and send`, 'ok');
    } catch (e) { toast(e.message, 'err'); }
    setBusy('');
  };
  if (!s) return null;
  return (
    <div className="grid g2">
      <Card title={<div className="row"><Icon name="sparkle" size={18} /><h3>OpenAI (AI features)</h3>{s.openai_key?.saved ? <Badge tone="green">Connected {s.openai_key.hint}</Badge> : <Badge tone="red">Not set</Badge>}</div>}>
        <div className="col">
          <Field label="OpenAI API key" hint="(stored encrypted, never shown again)"><Input type="password" placeholder={s.openai_key?.saved ? 'Saved — type to replace' : 'sk-…'} value={f.openai_key} onChange={(v) => setF({ ...f, openai_key: v })} /></Field>
          <Field label="Model"><Select value={f.ai_model} onChange={(v) => setF({ ...f, ai_model: v })} options={['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini']} /></Field>
          <div className="muted small">Used by: Mail AI assistant, inquiry extraction, and SO conversion of non-standard PDFs/Excels.</div>
          <div className="row"><Btn kind="primary" busy={busy === 'save'} onClick={() => save(['openai_key', 'ai_model'])}>Save</Btn><Btn busy={busy === 'ai'} onClick={() => test('ai')}>Test connection</Btn></div>
        </div>
      </Card>
      <Card title={<div className="row"><Icon name="mail" size={18} /><h3>Gmail (read & send mails)</h3>{s.gmail_app_password?.saved ? <Badge tone="green">Connected</Badge> : <Badge tone="red">Not set</Badge>}</div>}>
        <div className="col">
          <Field label="Gmail address"><Input value={f.gmail_user} onChange={(v) => setF({ ...f, gmail_user: v })} placeholder="nutbolt519@gmail.com" /></Field>
          <Field label="Gmail App Password" hint="(16 letters, from Google Account → Security → App passwords)"><Input type="password" placeholder={s.gmail_app_password?.saved ? 'Saved — type to replace' : 'xxxx xxxx xxxx xxxx'} value={f.gmail_app_password} onChange={(v) => setF({ ...f, gmail_app_password: v })} /></Field>
          <Field label="Sender name"><Input value={f.mail_from_name} onChange={(v) => setF({ ...f, mail_from_name: v })} /></Field>
          <div className="muted small">IMAP must be on in Gmail settings (Forwarding and POP/IMAP → Enable IMAP). Used by: Receivable reminders, Quotation follow-ups and Mail Automation.</div>
          <div className="row"><Btn kind="primary" busy={busy === 'save'} onClick={() => save(['gmail_user', 'gmail_app_password', 'mail_from_name'])}>Save</Btn><Btn busy={busy === 'mail'} onClick={() => test('mail')}>Test connection</Btn></div>
        </div>
      </Card>
    </div>
  );
}

const COMPANY_FIELDS = [
  ['name', 'Company name'], ['address', 'Address', 'area'], ['phone', 'Mobile / Phone'], ['email', 'Email'], ['website', 'Website'],
  ['gstin', 'GSTIN'], ['pan', 'PAN'], ['msme', 'MSME / Udyam No.'], ['officeTime', 'Office time line'],
  ['bankName', 'Bank name'], ['bankBranch', 'Branch'], ['bankAccount', 'Account no.'], ['bankIfsc', 'IFSC'], ['gpay', 'GPay no. (with name)'], ['signature', 'Mail signature name'],
];

function Company() {
  const toast = useToast();
  const [c, setC] = useState(null);
  useEffect(() => { getSettings().then((s) => setC(s.company || {
    name: 'NEHAL TOOLS', address: 'A-2/101/A&B -6 GIDC MAKARPURA NR.PARAGON COMPANY NR.VADSAR BRIDGE, VADODARA 390010.', gstin: '24AASPL6861E1ZF', pan: 'AASPL6861E', website: 'www.nutbolt.in', phone: '8000 95 8000', msme: 'GJ-24-0032414',
    officeTime: 'OFFICE TIME : MON TO FRI 9:00AM TO 6:00 PM AND SATURDAY 9:00AM TO 5:00 PM (SUNDAY : OFF)', bankName: 'IDFC FIRST BANK', bankBranch: 'MAKARPURA', bankIfsc: 'IDFB0042383',
  })); }, []);
  if (!c) return null;
  return (
    <Card title="Company details (used in mails, slips, invoices and labels)" actions={<Btn kind="primary" onClick={async () => { await saveSetting('company', c); toast('Company details saved', 'ok'); }}>Save</Btn>}>
      <div className="grid g3">
        {COMPANY_FIELDS.map(([k, l, t]) => (
          <Field key={k} label={l} style={t ? { gridColumn: '1/-1' } : null}>{t ? <Textarea value={c[k]} onChange={(v) => setC({ ...c, [k]: v })} style={{ minHeight: 60 }} /> : <Input value={c[k]} onChange={(v) => setC({ ...c, [k]: v })} />}</Field>
        ))}
      </div>
    </Card>
  );
}

function MyPassword() {
  const toast = useToast();
  const [p, setP] = useState('');
  return (
    <Card title="Change my password">
      <div className="row" style={{ maxWidth: 480 }}>
        <Input type="password" value={p} onChange={setP} placeholder="New password (min 6)" />
        <Btn kind="primary" onClick={async () => { try { await api('/api/users', { method: 'POST', body: { action: 'change-password', password: p } }); setP(''); toast('Password changed', 'ok'); } catch (e) { toast(e.message, 'err'); } }}>Change</Btn>
      </div>
    </Card>
  );
}

function AdminInner() {
  const { user } = useMe();
  const sp = useSearchParams();
  const [tab, setTab] = useState(sp.get('tab') || (user.isAdmin ? 'users' : 'masters'));
  const tabs = user.isAdmin
    ? [{ key: 'users', label: 'Users & Roles', icon: 'user' }, { key: 'integrations', label: 'Integrations', icon: 'key' }, { key: 'company', label: 'Company', icon: 'settings' }, { key: 'masters', label: 'Masters', icon: 'db' }, { key: 'me', label: 'My password', icon: 'key' }]
    : [{ key: 'masters', label: 'Masters', icon: 'db' }, { key: 'me', label: 'My password', icon: 'key' }];
  return (
    <div>
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === 'users' && <Users />}
      {tab === 'integrations' && <Integrations />}
      {tab === 'company' && <Company />}
      {tab === 'masters' && <Masters />}
      {tab === 'me' && <MyPassword />}
    </div>
  );
}

export default function AdminPage() {
  return <Suspense><AdminInner /></Suspense>;
}
