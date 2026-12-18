import { handler, requireUser, requireAdmin, HttpError } from '@/lib/server/auth';
import { getAllSettings, setSetting } from '@/lib/server/db';

const SECRET_KEYS = ['openai_key', 'gmail_app_password'];
// Non-admin users may save these (module owners need them)
const MODULE_KEYS = { payroll: 'hr', receivables: 'receivables', quotation: 'quotations', so: 'so', mail_ui: 'mail' };

export const GET = handler(async () => {
  await requireUser();
  return { settings: await getAllSettings() };
});

// body: { key, value }
export const POST = handler(async (req) => {
  const { key, value } = await req.json();
  if (!key) throw new HttpError(400, 'key required');
  const u = await requireUser();
  if (!u.isAdmin && !(MODULE_KEYS[key] && u.modules.includes(MODULE_KEYS[key]))) await requireAdmin();
  if (SECRET_KEYS.includes(key)) {
    if (value === undefined || value === '__keep__') return { ok: true };
    await setSetting(key, value, true);
  } else await setSetting(key, value, false);
  return { ok: true };
});
