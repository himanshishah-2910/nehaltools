import { handler } from '@/lib/server/auth';
import { listRecords, createRecords, upsertRecords, deleteRecords } from '@/lib/server/db';
import { userFor } from '@/lib/server/records-access';

export const GET = handler(async (req, { params }) => {
  const { coll } = await params;
  await userFor(coll, false);
  const sp = new URL(req.url).searchParams;
  const filters = {};
  for (const [k, v] of sp.entries()) if (k.startsWith('f.')) filters[k.slice(2)] = v;
  const items = await listRecords(coll, filters, { order: sp.get('order') || 'id', limit: Number(sp.get('limit') || 20000) });
  return { items };
});

// body: { items: [...], upsertKey?: 'field' } or a single object
export const POST = handler(async (req, { params }) => {
  const { coll } = await params;
  const u = await userFor(coll, true);
  const body = await req.json();
  const items = Array.isArray(body.items) ? body.items : [body];
  if (body.replaceAll) await deleteRecords(coll, 'all');
  if (body.upsertKey) return await upsertRecords(coll, items, body.upsertKey, u.username);
  const created = await createRecords(coll, items, u.username);
  return { items: created };
});

// body: { ids: [..] } or { all: true }
export const DELETE = handler(async (req, { params }) => {
  const { coll } = await params;
  await userFor(coll, true);
  const body = await req.json().catch(() => ({}));
  if (body.all) await deleteRecords(coll, 'all');
  else await deleteRecords(coll, body.ids || []);
  return { ok: true };
});
