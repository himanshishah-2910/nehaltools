// Parsers for uploaded Excel sheets (rows = array of arrays from SheetJS)
import { amountDbCr, toISO } from './format';

// Miracle "Receivables / outstanding letter" report
export function parseReceivableReport(rows) {
  const parties = [];
  let cur = null;
  let inBills = false;
  for (const r of rows) {
    const a = r[0];
    if (typeof a === 'string' && /^\s*To,/i.test(a)) {
      const lines = a.split('\n').map((s) => s.trim()).filter(Boolean);
      const name = (lines[1] || '').replace(/,\s*$/, '').trim();
      const phone = (a.match(/M\.\s*:\s*([\d\s+-]{6,})/) || [])[1]?.trim() || '';
      const addrEnd = lines.findIndex((l) => /^M\.\s*:/.test(l) || /^Dear/i.test(l));
      const address = lines.slice(2, addrEnd > 2 ? addrEnd : 6).filter((l) => !/^,\s*$/.test(l)).join(', ').replace(/,\s*,/g, ',');
      const asOn = (a.match(/as on date\s*(\d{1,2}\/\d{1,2}\/\d{4})/i) || [])[1];
      cur = { name, phone, address, reportDate: toISO(asOn), onAccount: 0, bills: [] };
      parties.push(cur);
      inBills = true; // the column header row appears only once at the top of the report
      continue;
    }
    if (!cur) continue;
    if (String(a || '').trim() === 'Date' && /Bill/i.test(String(r[1] || ''))) { inBills = true; continue; }
    if (typeof a === 'string' && /Kindly arrange/i.test(a)) { inBills = false; continue; }
    if (!inBills) continue;
    if (/On Account/i.test(String(r[1] || ''))) { const v = amountDbCr(r[7]); cur.onAccount = v < 0 ? -v : 0; continue; }
    const billNo = String(r[1] || '').trim();
    if (!billNo || !a) continue;
    cur.bills.push({
      party: cur.name, billDate: toISO(a), billNo, poNo: String(r[2] || '').trim(), type: r[3] || 'Sale',
      ageDays: Number(r[4]) || 0, billAmount: amountDbCr(r[5]), adjAmount: Math.abs(amountDbCr(r[6])), pending: amountDbCr(r[7]),
    });
  }
  return parties;
}

const clean = (v) => (v === null || v === undefined ? '' : String(v).replace(/\s+/g, ' ').trim());
export const normPerson = (v) => clean(v).toUpperCase().replace(/\.$/, '').replace(/\s+\./g, '.');

// Quotation register sheet
export function parseQuotationSheet(rows) {
  const h = rows.findIndex((r) => r.some((c) => /QT\s*NO/i.test(String(c || ''))));
  if (h < 0) return [];
  const hdr = rows[h].map((c) => clean(c).toUpperCase());
  const ix = (re) => hdr.findIndex((c) => re.test(c));
  const col = {
    sr: ix(/^SR/), receivingDate: ix(/RECEIV/), sendingDate: ix(/SENDING/), qtNo: ix(/QT\s*NO/), party: ix(/PARTY/), mode: ix(/^MODE/),
    person: ix(/PERSON/), maker: ix(/MAKER/), sendStatus: ix(/SEND STATUS/), followUpBy: ix(/FOLLOW UP BY/), followUpDate: ix(/FOLLOW UP DATE/),
    followUpStatus: ix(/FOLLOW UP STATUS/), items: ix(/NO\.?\s*OF\s*ITEM/), amount: ix(/^AMT/), orderStatus: ix(/ORDER STATUS/), poAmount: ix(/PO AMT/), poDate: ix(/PO DATE/), poNo: ix(/PO NO/),
  };
  const out = [];
  for (const r of rows.slice(h + 1)) {
    const g = (k) => (col[k] >= 0 ? r[col[k]] : null);
    if (!clean(g('party')) && !clean(g('qtNo'))) continue;
    const rec = {
      sr: Number(g('sr')) || null,
      receivingDate: toISO(g('receivingDate')), sendingDate: toISO(g('sendingDate')),
      qtNo: clean(g('qtNo')), party: clean(g('party')).toUpperCase(), mode: clean(g('mode')).toUpperCase(), person: clean(g('person')),
      maker: normPerson(g('maker')), sendStatus: clean(g('sendStatus')).toUpperCase(), followUpBy: normPerson(g('followUpBy')),
      followUpDate: toISO(g('followUpDate')), followUpStatus: clean(g('followUpStatus')), items: Number(g('items')) || null,
      amount: Number(g('amount')) || null, orderStatus: clean(g('orderStatus')).toUpperCase(), poAmount: Number(g('poAmount')) || null,
      poDate: toISO(g('poDate')), poNo: clean(g('poNo')),
    };
    // Excel often swaps day/month in the follow-up date: fix when it falls before the quotation date
    const base = rec.sendingDate || rec.receivingDate;
    if (rec.followUpDate && base && rec.followUpDate < base) {
      const [y, m, d] = rec.followUpDate.split('-');
      const sw = `${y}-${d}-${m}`;
      if (Number(d) <= 12 && sw >= base) rec.followUpDate = sw;
    }
    out.push(rec);
  }
  return out;
}

// ---------- Discount sheet ----------
// "UNBRACO(50 %)ADDI", "SS304(NEW 55 %) ADDI", "TVS (25 %)ADDI", "IMP HEX(UNBRACO 55 % SHOW)", "OLD RATE + 9%"
export function parseDiscountText(s) {
  const t = clean(s).toUpperCase();
  if (!t) return null;
  const pct = t.match(/(\d+(?:\.\d+)?)\s*%/);
  const mode = (t.match(/\b(ADDI|SHOW)\b/) || [])[1] || '';
  if (!pct && !mode) return null;
  const brand = t.split('(')[0].replace(/\b(ADDI|SHOW)\b/, '').replace(/[\d.]+\s*%/, '').trim() || 'GENERAL';
  const tag = (t.match(/\b(OLD|NEW)\b/) || [])[1] || '';
  return { brand, pct: pct ? Number(pct[1]) : null, mode, tag, raw: clean(s) };
}

export function parseDiscountSheets(sheets) {
  const out = [];
  Object.entries(sheets).forEach(([sheetName, rows], si) => {
    const h = rows.findIndex((r) => r.some((c) => /PARTY\s*NAME/i.test(String(c || ''))));
    if (h < 0) return;
    const hdr = rows[h].map((c) => clean(c).toUpperCase());
    const pIx = hdr.findIndex((c) => /PARTY/.test(c));
    let last = null;
    for (const r of rows.slice(h + 1)) {
      const party = clean(r[pIx]);
      const cells = r.slice(pIx + 1).map(clean).filter(Boolean);
      if (!party && !cells.length) continue;
      const rules = [], notes = [], entries = [];
      let contact = '';
      for (let i = pIx + 1; i < r.length; i++) {
        const v = clean(r[i]);
        if (!v) continue;
        const isEntryCol = /ENTRY/.test(hdr[i] || '');
        const d = parseDiscountText(v);
        if (d && !isEntryCol && !/^NOTE/i.test(v) && (d.mode || v.length < 25)) rules.push(d);
        else if (isEntryCol || /^[UIF](\s*\/\s*[UIF])*$|^(SS|TVS|U|I|F)(\s|$)/.test(v.toUpperCase()) && v.length <= 9) entries.push(v.replace(/\s*\n\s*/g, '/'));
        else if (/^MR\.?|SIR$|BHAI$/i.test(v)) contact = v;
        else notes.push(v);
      }
      if (rules.length && entries.length) rules.forEach((ru, k) => { ru.entry = entries[k] || entries[0]; });
      if (!party && last) { last.rules.push(...rules); last.notes = [last.notes, ...notes].filter(Boolean).join(' · '); continue; }
      if (!party) continue;
      last = { party: party.toUpperCase(), list: `List ${String.fromCharCode(65 + si)} (${sheetName})`, rules, entry: entries.join(', '), notes: notes.join(' · '), contact };
      out.push(last);
    }
  });
  return out;
}
