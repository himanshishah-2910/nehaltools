import { handler, requireUser } from '@/lib/server/auth';
import { listRecords, getSetting } from '@/lib/server/db';
import { canUse } from '@/lib/modules';
import { DEFAULT_RECV, partySummary } from '@/lib/shared/receivables';
import { todayISO, addDays } from '@/lib/shared/format';

export const GET = handler(async () => {
  const u = await requireUser();
  const out = {};
  const today = todayISO();
  if (canUse(u, 'receivables')) {
    const settings = { ...DEFAULT_RECV, ...(await getSetting('receivables', {})) };
    const parties = await listRecords('recv_parties');
    const bills = await listRecords('recv_bills');
    let total = 0, overdue = 0, soon = 0, nSoonParties = 0, nOverParties = 0;
    const top = [];
    for (const p of parties) {
      const s = partySummary(p, bills.filter((b) => b.party === p.name), settings, today);
      total += s.total; overdue += s.overdue; soon += s.dueSoon;
      if (s.nSoon) nSoonParties++;
      if (s.nOver) nOverParties++;
      top.push({ name: p.name, total: s.total, overdue: s.overdue });
    }
    top.sort((a, b) => b.overdue - a.overdue);
    out.receivables = { total, overdue, soon, nSoonParties, nOverParties, parties: parties.length, top: top.slice(0, 6) };
  }
  if (canUse(u, 'quotations')) {
    const q = await listRecords('quotations');
    const open = q.filter((x) => !/DONE|CLOSE|LOST|WON/i.test(x.orderStatus || ''));
    const dueFollow = open.filter((x) => x.followUpDate && x.followUpDate <= today);
    const month = today.slice(0, 7);
    out.quotations = {
      total: q.length, open: open.length, dueFollow: dueFollow.length,
      thisMonth: q.filter((x) => (x.sendingDate || x.receivingDate || '').startsWith(month)).length,
      won: q.filter((x) => /DONE|WON/i.test(x.orderStatus || '')).length,
      closed: q.filter((x) => /CLOSE|LOST/i.test(x.orderStatus || '')).length,
    };
  }
  if (canUse(u, 'plating')) {
    const po = await listRecords('plating_orders');
    let outKg = 0, inKg = 0, open = 0, toVerify = 0;
    for (const o of po) {
      const sent = (o.items || []).reduce((a, i) => a + Number(i.qty || 0), 0);
      const rec = (o.receipts || []).reduce((a, r) => a + Number(r.qty || 0), 0);
      outKg += sent; inKg += rec;
      if (o.status !== 'Closed') open++;
      if ((o.receipts || []).some((r) => !r.verified)) toVerify++;
    }
    out.plating = { orders: po.length, open, pendingKg: Math.max(0, outKg - inKg), toVerify };
  }
  if (canUse(u, 'hr')) {
    const emps = (await listRecords('employees')).filter((e) => e.active !== false);
    const att = await listRecords('attendance', { date: today });
    const last = att.length ? att : await (async () => {
      const all = await listRecords('attendance', { date__gte: addDays(today, -62) });
      const lastDate = all.map((a) => a.date).sort().pop();
      return all.filter((a) => a.date === lastDate);
    })();
    out.hr = {
      employees: emps.length, date: last[0]?.date || today,
      present: last.filter((a) => ['P', 'HD'].includes(a.status)).length,
      missing: last.filter((a) => a.status === 'MP').length,
      absent: last.filter((a) => a.status === 'A').length,
    };
  }
  if (canUse(u, 'mail')) {
    const inq = await listRecords('inquiries', { date__gte: addDays(today, -7) });
    out.mail = { inquiries7: inq.length };
  }
  if (canUse(u, 'so')) {
    const so = await listRecords('so_conversions', { date__gte: today.slice(0, 7) + '-01' });
    out.so = { thisMonth: so.length, items: so.reduce((a, s) => a + (s.items?.length || 0), 0) };
  }
  if (canUse(u, 'discounts')) {
    const d = await listRecords('discounts');
    out.discounts = { parties: d.length };
  }
  return out;
});
