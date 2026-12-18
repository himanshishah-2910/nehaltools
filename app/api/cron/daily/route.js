import { NextResponse } from 'next/server';
import { listRecords, getSetting, updateRecord, createRecords } from '@/lib/server/db';
import { sendMail } from '@/lib/server/mail';
import { DEFAULT_RECV, DEFAULT_TEMPLATES, partySummary, buildReminder } from '@/lib/shared/receivables';
import { todayISO, daysBetween } from '@/lib/shared/format';

export const maxDuration = 60;

// Daily automation: sends receivable reminders automatically ONLY if "Auto-send" is switched on in Receivables → Settings.
export async function GET(req) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  try {
    const settings = { ...DEFAULT_RECV, ...(await getSetting('receivables', {})) };
    if (!settings.autoSend) return NextResponse.json({ ok: true, skipped: 'auto-send is off' });
    const company = await getSetting('company', {});
    const parties = await listRecords('recv_parties');
    const bills = await listRecords('recv_bills');
    const tpls = await listRecords('mail_templates');
    const pick = (key) => tpls.find((t) => t.key === key) || DEFAULT_TEMPLATES.find((t) => t.key === key);
    const today = todayISO();
    let sent = 0; const errors = [];
    for (const p of parties) {
      if (!p.email || p.noAuto) continue;
      if (p.lastReminder && daysBetween(p.lastReminder.slice(0, 10), today) < Number(settings.repeatDays || 7)) continue;
      const pb = bills.filter((b) => b.party === p.name);
      const sum = partySummary(p, pb, settings, today);
      if (!sum.nOver && !sum.nSoon) continue;
      const tpl = pick(sum.nOver ? 'recv-overdue' : 'recv-soon');
      const mail = buildReminder(tpl, p, pb, settings, company, today);
      try {
        await sendMail({ to: p.email, cc: [p.cc, settings.cc].filter(Boolean).join(','), subject: mail.subject, html: mail.html, text: mail.text });
        await updateRecord('recv_parties', p.id, { lastReminder: new Date().toISOString() });
        await createRecords('recv_logs', [{ party: p.name, to: p.email, subject: mail.subject, amount: sum.total, template: tpl.name, at: new Date().toISOString(), by: 'Auto (daily)' }], 'cron');
        sent++;
      } catch (e) { errors.push(p.name + ': ' + e.message); }
    }
    return NextResponse.json({ ok: true, sent, errors });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
