import { handler, requireUser } from '@/lib/server/auth';
import { getSetting } from '@/lib/server/db';

export const GET = handler(async () => {
  const user = await requireUser();
  const company = await getSetting('company', {});
  return { user, company };
});
