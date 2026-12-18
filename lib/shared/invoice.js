import { numberToWords } from './format';

export function fyOf(iso) {
  const [y, m] = (iso || new Date().toISOString()).slice(0, 7).split('-').map(Number);
  const s = m >= 4 ? y : y - 1;
  return `${String(s).slice(2)}-${String(s + 1).slice(2)}`;
}

export function invoiceTotals(inv, companyState = '24') {
  const items = (inv.items || []).map((it) => {
    const gross = Number(it.qty || 0) * Number(it.rate || 0);
    const amount = +(gross * (1 - Number(it.disc || 0) / 100)).toFixed(2);
    return { ...it, amount };
  });
  const sub = items.reduce((a, i) => a + i.amount, 0);
  const inter = inv.gstin && String(inv.gstin).slice(0, 2) !== companyState;
  const taxByRate = {};
  for (const i of items) { const g = Number(i.gst ?? 18); taxByRate[g] = (taxByRate[g] || 0) + i.amount; }
  let cgst = 0, sgst = 0, igst = 0;
  for (const [g, base] of Object.entries(taxByRate)) {
    if (inter) igst += (base * Number(g)) / 100;
    else { cgst += (base * Number(g)) / 200; sgst += (base * Number(g)) / 200; }
  }
  cgst = +cgst.toFixed(2); sgst = +sgst.toFixed(2); igst = +igst.toFixed(2);
  const raw = sub + cgst + sgst + igst;
  const total = Math.round(raw);
  return { items, sub: +sub.toFixed(2), cgst, sgst, igst, inter, roundOff: +(total - raw).toFixed(2), total, words: numberToWords(total), qty: items.reduce((a, i) => a + Number(i.qty || 0), 0) };
}
