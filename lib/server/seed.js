import crypto from 'crypto';
import zlib from 'zlib';
import bcrypt from 'bcryptjs';

// Loads the encrypted starter data once. Runs inside migrate(), so it uses the raw sql handle.
export async function runSeed(s, T) {
  const [claim] = await s`insert into ${T(s, 'settings')} (key, value, secret) values ('seed_v1', ${s.json({ at: new Date().toISOString() })}, false)
    on conflict (key) do nothing returning key`;
  if (!claim) return;
  let data;
  try {
    const { default: blob } = await import('./seed-data');
    const [iv, tag, enc] = blob.split('.');
    const key = crypto.createHash('sha256').update(process.env.AUTH_SECRET || '').digest();
    const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'));
    d.setAuthTag(Buffer.from(tag, 'base64'));
    data = JSON.parse(zlib.gunzipSync(Buffer.concat([d.update(Buffer.from(enc, 'base64')), d.final()])).toString('utf8'));
  } catch (e) {
    console.error('Seed not loaded:', e.message);
    return;
  }
  const put = async (coll, items) => {
    for (let i = 0; i < (items || []).length; i += 300) {
      const chunk = items.slice(i, i + 300).map((x) => ({ coll, data: x, created_by: 'import' }));
      await s`insert into ${T(s, 'records')} ${s(chunk, 'coll', 'data', 'created_by')}`;
    }
  };
  const colls = ['clients', 'products', 'recv_parties', 'recv_bills', 'quotations', 'discounts', 'employees', 'attendance', 'plating_orders', 'plating_vendors', 'invoices', 'so_conversions', 'label_sets', 'inquiries', 'mail_contacts', 'mail_templates'];
  for (const c of colls) await put(c, data[c]);
  if (data.payroll_nov?.length) await put('payroll', [{ month: '2026-11', status: 'draft', rows: data.payroll_nov, savedBy: 'Import (salary sheet)', savedAt: new Date().toISOString() }]);
  if (data.company) await s`insert into ${T(s, 'settings')} (key, value, secret) values ('company', ${s.json(data.company)}, false) on conflict (key) do update set value = excluded.value`;
  if (data.admin_password) await s`update ${T(s, 'users')} set password_hash = ${bcrypt.hashSync(data.admin_password, 10)} where username = ${process.env.ADMIN_USERNAME || 'admin'}`;
  console.log('Seed loaded');
}
