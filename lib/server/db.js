import postgres from 'postgres';
import bcrypt from 'bcryptjs';
import { encrypt, decrypt } from './crypto';
import { runSeed } from './seed';

export const SCHEMA = (process.env.DB_SCHEMA || 'public').replace(/[^a-z0-9_]/gi, '');
export const T = (s, name) => s(`${SCHEMA}.${name}`);

let _sql = globalThis.__nt_sql;
let _ready = globalThis.__nt_ready;

export function sql() {
  if (!_sql) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL is not set');
    const local = /localhost|127\.0\.0\.1/.test(url);
    _sql = postgres(url, { prepare: false, ssl: local ? false : 'require', max: 5, idle_timeout: 20, onnotice: () => {} });
    globalThis.__nt_sql = _sql;
  }
  return _sql;
}

export async function db() {
  const s = sql();
  if (!_ready) {
    _ready = migrate(s);
    globalThis.__nt_ready = _ready;
  }
  try {
    await _ready;
  } catch (e) {
    _ready = null;
    globalThis.__nt_ready = null;
    throw e;
  }
  return s;
}

async function migrate(s) {
  if (SCHEMA !== 'public') {
    const [ex] = await s`select 1 from pg_namespace where nspname = ${SCHEMA}`;
    if (!ex) await s`create schema ${s(SCHEMA)}`;
  }
  await s`create table if not exists ${T(s, 'users')} (
    id serial primary key, username text unique not null, name text, password_hash text not null,
    role text, modules jsonb not null default '[]', is_admin boolean not null default false,
    active boolean not null default true, created_at timestamptz not null default now())`;
  await s`create table if not exists ${T(s, 'roles')} (id serial primary key, name text unique not null, modules jsonb not null default '[]')`;
  await s`create table if not exists ${T(s, 'settings')} (key text primary key, value jsonb, secret boolean not null default false, updated_at timestamptz default now())`;
  await s`create table if not exists ${T(s, 'records')} (
    id bigserial primary key, coll text not null, data jsonb not null default '{}',
    created_at timestamptz not null default now(), updated_at timestamptz not null default now(), created_by text)`;
  await s`create index if not exists records_coll_idx on ${T(s, 'records')} (coll)`;
  const [{ n }] = await s`select count(*)::int as n from ${T(s, 'users')}`;
  if (n === 0) {
    const username = process.env.ADMIN_USERNAME || 'admin';
    const pw = process.env.ADMIN_PASSWORD || 'Admin@123';
    await s`insert into ${T(s, 'users')} (username, name, password_hash, role, is_admin, modules)
      values (${username}, 'Administrator', ${bcrypt.hashSync(pw, 10)}, 'Admin', true, '[]')`;
    await s`insert into ${T(s, 'roles')} (name, modules) values
      ('Accounts', '["receivables","discounts","masters"]'),
      ('Sales', '["so","quotations","discounts","mail"]'),
      ('Store', '["plating","so"]'),
      ('HR', '["hr"]') on conflict do nothing`;
  }
  await runSeed(s, T);
}

// ---------- records ----------
const row = (r) => ({ ...r.data, id: Number(r.id), _created: r.created_at, _updated: r.updated_at });

export async function listRecords(coll, filters = {}, { limit = 20000, order = 'id' } = {}) {
  const s = await db();
  let where = s`coll = ${coll}`;
  for (const [k, v] of Object.entries(filters)) {
    if (v === undefined || v === null || v === '') continue;
    if (k.endsWith('__gte')) where = s`${where} and data->>${k.slice(0, -5)} >= ${String(v)}`;
    else if (k.endsWith('__lte')) where = s`${where} and data->>${k.slice(0, -5)} <= ${String(v)}`;
    else where = s`${where} and data->>${k} = ${String(v)}`;
  }
  const rows = order === 'desc'
    ? await s`select * from ${T(s, 'records')} where ${where} order by id desc limit ${limit}`
    : await s`select * from ${T(s, 'records')} where ${where} order by id asc limit ${limit}`;
  return rows.map(row);
}

export async function getRecord(coll, id) {
  const s = await db();
  const [r] = await s`select * from ${T(s, 'records')} where coll = ${coll} and id = ${id}`;
  return r ? row(r) : null;
}

function clean(d) {
  const o = { ...d };
  delete o.id; delete o._created; delete o._updated;
  return o;
}

export async function createRecords(coll, items, user) {
  const s = await db();
  if (!items.length) return [];
  const out = [];
  for (let i = 0; i < items.length; i += 500) {
    const chunk = items.slice(i, i + 500).map((d) => ({ coll, data: clean(d), created_by: user || null }));
    const rows = await s`insert into ${T(s, 'records')} ${s(chunk, 'coll', 'data', 'created_by')} returning *`;
    out.push(...rows.map(row));
  }
  return out;
}

// Insert or merge-update by a key field (e.g. name, or emp|date)
export async function upsertRecords(coll, items, keyField, user) {
  const s = await db();
  const existing = await s`select id, data->>${keyField} as k from ${T(s, 'records')} where coll = ${coll}`;
  const map = new Map(existing.map((e) => [String(e.k ?? '').trim().toUpperCase(), Number(e.id)]));
  const inserts = [];
  const updates = [];
  const seen = new Map();
  for (const d of items) {
    const k = String(d[keyField] ?? '').trim().toUpperCase();
    if (!k) { inserts.push(d); continue; }
    if (map.has(k)) { const u = clean(d); delete u[keyField]; updates.push([map.get(k), JSON.stringify(u)]); }
    else if (seen.has(k)) Object.assign(seen.get(k), d);
    else { seen.set(k, d); inserts.push(d); }
  }
  for (let i = 0; i < updates.length; i += 500) {
    const chunk = updates.slice(i, i + 500);
    await s`update ${T(s, 'records')} as r set data = r.data || v.d::jsonb, updated_at = now()
      from (values ${s(chunk)}) as v(id, d) where r.id = v.id::bigint and r.coll = ${coll}`;
  }
  await createRecords(coll, inserts, user);
  return { inserted: inserts.length, updated: updates.length };
}

export async function updateRecord(coll, id, patch, replace = false) {
  const s = await db();
  const data = clean(patch);
  const [r] = replace
    ? await s`update ${T(s, 'records')} set data = ${s.json(data)}, updated_at = now() where coll = ${coll} and id = ${id} returning *`
    : await s`update ${T(s, 'records')} set data = data || ${s.json(data)}, updated_at = now() where coll = ${coll} and id = ${id} returning *`;
  return r ? row(r) : null;
}

export async function deleteRecords(coll, ids) {
  const s = await db();
  if (ids === 'all') return s`delete from ${T(s, 'records')} where coll = ${coll}`;
  return s`delete from ${T(s, 'records')} where coll = ${coll} and id in ${s(ids.map(Number))}`;
}

// ---------- settings ----------
export async function getSetting(key, fallback = null) {
  const s = await db();
  const [r] = await s`select value, secret from ${T(s, 'settings')} where key = ${key}`;
  if (!r) return fallback;
  if (r.secret) return r.value ? decrypt(r.value) : fallback;
  return r.value ?? fallback;
}

export async function setSetting(key, value, secret = false) {
  const s = await db();
  const v = secret ? (value ? encrypt(String(value)) : null) : value;
  await s`insert into ${T(s, 'settings')} (key, value, secret, updated_at) values (${key}, ${s.json(v)}, ${secret}, now())
    on conflict (key) do update set value = excluded.value, secret = excluded.secret, updated_at = now()`;
}

export async function getAllSettings() {
  const s = await db();
  const rows = await s`select key, value, secret from ${T(s, 'settings')}`;
  const out = {};
  for (const r of rows) {
    if (r.secret) {
      const plain = r.value ? decrypt(r.value) : '';
      out[r.key] = { saved: !!plain, hint: plain ? '••••' + plain.slice(-4) : '' };
    } else out[r.key] = r.value;
  }
  return out;
}
