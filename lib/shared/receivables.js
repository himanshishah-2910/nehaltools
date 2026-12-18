import { addDays, daysBetween, todayISO, inr, dmy } from './format';

export const DEFAULT_RECV = { defaultCreditDays: 30, remindBeforeDays: 5, repeatDays: 7, autoSend: false, cc: '' };

export function billStatus(bill, party, settings = DEFAULT_RECV, today = todayISO()) {
  const credit = Number(bill.creditDays ?? party?.creditDays ?? settings.defaultCreditDays ?? 30);
  const due = bill.billDate ? addDays(bill.billDate, credit) : today;
  const daysLeft = daysBetween(today, due);
  let state = 'ok';
  if (bill.status === 'paid') state = 'paid';
  else if (daysLeft < 0) state = 'overdue';
  else if (daysLeft <= Number(settings.remindBeforeDays ?? 5)) state = 'due-soon';
  return { credit, due, daysLeft, state, age: bill.billDate ? daysBetween(bill.billDate, today) : 0 };
}

export function partySummary(party, bills, settings, today = todayISO()) {
  const open = bills.filter((b) => b.status !== 'paid');
  let total = 0, overdue = 0, dueSoon = 0, nOver = 0, nSoon = 0, nextDue = null, oldest = 0;
  for (const b of open) {
    const st = billStatus(b, party, settings, today);
    const amt = Number(b.pending || 0);
    total += amt;
    if (st.state === 'overdue') { overdue += amt; nOver++; }
    if (st.state === 'due-soon') { dueSoon += amt; nSoon++; }
    if (!nextDue || st.due < nextDue) nextDue = st.due;
    oldest = Math.max(oldest, -st.daysLeft);
  }
  total -= Number(party?.onAccount || 0);
  const state = nOver ? 'overdue' : nSoon ? 'due-soon' : open.length ? 'ok' : 'clear';
  return { total, overdue, dueSoon, nOver, nSoon, nOpen: open.length, nextDue, maxOverdueDays: Math.max(0, oldest), state };
}

export const DEFAULT_TEMPLATES = [
  {
    name: 'Gentle reminder (due soon)', module: 'receivables', key: 'recv-soon',
    subject: 'Payment reminder – {company} – Rs. {total_due} as on {as_on}',
    body: `Dear Sir/Madam,

Greetings from {company}.

This is a gentle reminder that the following bill(s) of {party} will become due shortly. Total outstanding with us as on {as_on} is Rs. {total_due}.

{bill_table}

Kindly arrange the payment on or before the due date.

{bank_details}

Thanking you,
Yours faithfully,
For, {company}`,
  },
  {
    name: 'Overdue reminder', module: 'receivables', key: 'recv-overdue',
    subject: 'Overdue payment – {party} – Rs. {overdue_amount}',
    body: `Dear Sir/Madam,

With due respect, we have to inform you that in our books of account an amount of Rs. {total_due} is lying with you as on {as_on}, out of which Rs. {overdue_amount} is overdue.

{bill_table}

Kindly arrange to send the above said amount as early as possible.

{bank_details}

Your's faithfully,
For, {company}`,
  },
  {
    name: 'Final notice', module: 'receivables', key: 'recv-final',
    subject: 'FINAL REMINDER – outstanding Rs. {overdue_amount} – {party}',
    body: `Dear Sir/Madam,

In spite of our earlier reminders, the payment of Rs. {overdue_amount} is still pending (oldest bill overdue by {max_overdue_days} days).

{bill_table}

We request you to clear the dues within 3 days, failing which we may have to hold further supplies.

{bank_details}

For, {company}`,
  },
  {
    name: 'Quotation follow-up', module: 'quotations', key: 'qt-follow',
    subject: 'Follow-up: our quotation {qt_no} dated {qt_date}',
    body: `Dear {person},

Greetings from {company}.

We had sent you our quotation {qt_no} dated {qt_date}. Kindly let us know if you need any clarification or revision in rates / delivery.

We look forward to your valued order.

Thanks & Regards,
{sender}
{company}`,
  },
  {
    name: 'Quotation follow-up (2nd)', module: 'quotations', key: 'qt-follow-2',
    subject: 'Reminder: quotation {qt_no} – awaiting your order',
    body: `Dear {person},

This is a reminder regarding our quotation {qt_no} dated {qt_date}. Our rates are valid for a limited period, so kindly confirm your order at the earliest.

Please call us if you want us to revise anything.

Thanks & Regards,
{sender}
{company}`,
  },
];

export function fill(tpl, vars) {
  return String(tpl || '').replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : m));
}

export function bankDetails(company = {}) {
  const lines = [];
  if (company.bankName) lines.push('Bank Name : ' + company.bankName);
  if (company.bankBranch) lines.push('Branch : ' + company.bankBranch);
  if (company.bankAccount) lines.push('A/c No : ' + company.bankAccount);
  if (company.bankIfsc) lines.push('IFSC Code : ' + company.bankIfsc);
  if (company.gpay) lines.push('GPay No : ' + company.gpay);
  return lines.join('\n');
}

export function buildReminder(template, party, bills, settings, company, today = todayISO()) {
  const open = bills.filter((b) => b.status !== 'paid').sort((a, b) => (a.billDate || '').localeCompare(b.billDate || ''));
  const sum = partySummary(party, bills, settings, today);
  const rows = open.map((b) => {
    const st = billStatus(b, party, settings, today);
    return { ...b, ...st };
  });
  const textTable = rows.map((r) => `${dmy(r.billDate)} | ${r.billNo} | PO: ${r.poNo || '-'} | Due ${dmy(r.due)} | Rs. ${inr(r.pending)}${r.state === 'overdue' ? ' (overdue ' + -r.daysLeft + ' days)' : ''}`).join('\n');
  const htmlTable = `<table cellpadding="6" cellspacing="0" style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:13px;border:1px solid #c9d1dc">
<tr style="background:#1f2d3d;color:#fff"><th align="left">Date</th><th align="left">Bill No</th><th align="left">P.O. No</th><th align="left">Due Date</th><th align="right">Bill Amount</th><th align="right">Pending</th><th align="left">Status</th></tr>
${rows.map((r) => `<tr style="border-top:1px solid #e2e7ee"><td>${dmy(r.billDate)}</td><td>${r.billNo}</td><td>${r.poNo || ''}</td><td>${dmy(r.due)}</td><td align="right">${inr(r.billAmount)}</td><td align="right"><b>${inr(r.pending)}</b></td><td style="color:${r.state === 'overdue' ? '#c0392b' : r.state === 'due-soon' ? '#b9770e' : '#1e8449'}">${r.state === 'overdue' ? 'Overdue ' + -r.daysLeft + ' days' : r.state === 'due-soon' ? 'Due in ' + r.daysLeft + ' days' : 'Not due'}</td></tr>`).join('\n')}
${Number(party.onAccount || 0) ? `<tr><td colspan="5">On Account (CR)</td><td align="right">-${inr(party.onAccount)}</td><td></td></tr>` : ''}
<tr style="background:#f3f5f8"><td colspan="5"><b>Total outstanding</b></td><td align="right"><b>${inr(sum.total)}</b></td><td></td></tr></table>`;
  const vars = {
    party: party.name, contact: party.contact || 'Sir/Madam', total_due: inr(sum.total), overdue_amount: inr(sum.overdue),
    as_on: dmy(today), company: company.name || 'NEHAL TOOLS', bank_details: bankDetails(company), max_overdue_days: sum.maxOverdueDays,
  };
  const subject = fill(template.subject, vars);
  const bodyText = fill(template.body, { ...vars, bill_table: textTable });
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const bodyHtml = fill(esc(template.body), { ...vars, bill_table: '%%TABLE%%' })
    .split('\n').join('<br>')
    .replace('%%TABLE%%', htmlTable);
  return { subject, text: bodyText, html: `<div style="font-family:Arial,sans-serif;font-size:14px;color:#1b2430">${bodyHtml}</div>`, summary: sum };
}
