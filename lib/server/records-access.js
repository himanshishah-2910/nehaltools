import { COLLECTIONS, canUse } from '../modules';
import { HttpError, requireUser } from './auth';

export async function userFor(coll, write) {
  const def = COLLECTIONS[coll];
  if (!def) throw new HttpError(404, 'Unknown collection ' + coll);
  const u = await requireUser();
  if (!write && def.readAll) return u;
  if (!canUse(u, def.module)) throw new HttpError(403, 'You do not have access to this module');
  return u;
}
