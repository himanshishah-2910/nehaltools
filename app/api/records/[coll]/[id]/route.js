import { handler, HttpError } from '@/lib/server/auth';
import { getRecord, updateRecord, deleteRecords } from '@/lib/server/db';
import { userFor } from '@/lib/server/records-access';

export const GET = handler(async (req, { params }) => {
  const { coll, id } = await params;
  await userFor(coll, false);
  const item = await getRecord(coll, id);
  if (!item) throw new HttpError(404, 'Not found');
  return { item };
});

export const PUT = handler(async (req, { params }) => {
  const { coll, id } = await params;
  await userFor(coll, true);
  const body = await req.json();
  const item = await updateRecord(coll, id, body.data || body, !!body.replace);
  if (!item) throw new HttpError(404, 'Not found');
  return { item };
});

export const DELETE = handler(async (req, { params }) => {
  const { coll, id } = await params;
  await userFor(coll, true);
  await deleteRecords(coll, [id]);
  return { ok: true };
});
