// Parser for Nehal Tools (Miracle) SALES ORDER / PURCHASE ORDER PDFs.
// Returns [{orderNo, date, party, city, poNo, status, docType, preparedBy, items:[{sr, item, description, qty, unit}]}]
const NUM = /^-?\d[\d,]*\.?\d*$/;

function after(text, label) {
  const i = text.indexOf(label);
  return i < 0 ? '' : text.slice(i + label.length).trim();
}

export function parseSoPages(pages) {
  const orders = new Map();
  for (const lines of pages) {
    const all = lines.map((l) => l.text);
    const joined = all.join('\n');
    if (!/Order No\.?\s*:/i.test(joined)) continue;
    let o = { orderNo: '', date: '', party: '', city: '', poNo: '', status: '', docType: '', preparedBy: '', items: [] };
    let cols = null;
    let inItems = false;
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      const t = l.text;
      if (/SALES ORDER|PURCHASE ORDER|QUOTATION/i.test(t) && !o.docType) o.docType = (t.match(/SALES ORDER|PURCHASE ORDER|QUOTATION/i) || [''])[0].toUpperCase();
      if (/Order No\.?\s*:/i.test(t)) {
        const m = t.match(/Order No\.?\s*:\s*(\S+)/i);
        if (m) o.orderNo = m[1];
        const d = t.match(/Date\s*:\s*(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4})/i);
        if (d) o.date = d[1];
        continue;
      }
      if (/^M\/s\.?\s*:/i.test(t)) {
        o.party = after(t, ':').trim();
        const nxt = lines[i + 1]?.text || '';
        if (nxt && !/P\s*O No|Order By/i.test(nxt)) o.city = nxt.trim();
        continue;
      }
      if (/P\s*O\s*No\.?\s*:/i.test(t)) {
        const st = t.match(/STATUS\s*:\s*(.+)$/i);
        if (st) o.status = st[1].trim();
        o.poNo = t.replace(/STATUS\s*:.*$/i, '').replace(/^.*P\s*O\s*No\.?\s*:/i, '').trim().replace(/\s*\/\s*$/, '');
        continue;
      }
      if (/Order By\s*:/i.test(t)) {
        o.orderBy = (t.match(/Order By\s*:\s*(.*?)\s*(?:Order\s+Ap|$)/i) || [])[1]?.trim() || '';
        o.approval = (t.match(/Order\s+Ap\w*\s*:\s*(.+)$/i) || [])[1]?.trim() || '';
        continue;
      }
      if (/^Sr\.?\b/i.test(t) && /Product/i.test(t)) {
        cols = {};
        for (const it of l.items) {
          const s = it.str.trim();
          if (/^Sr/i.test(s)) cols.sr = it.x;
          else if (/Product/i.test(s)) cols.product = it.x;
          else if (/Per Pcs/i.test(s)) cols.perPcs = it.x;
          else if (/^Net$/i.test(s)) cols.net = it.x;
          else if (/^Qty/i.test(s)) cols.qty = it.x;
          else if (/Conv/i.test(s)) cols.conv = it.x;
          else if (/KGS/i.test(s)) cols.kgs = it.x;
          else if (/^Unit/i.test(s)) cols.unit = it.x;
        }
        inItems = true;
        continue;
      }
      if (!inItems) continue;
      if (/^TOTAL\b/i.test(t)) { inItems = false; continue; }
      if (/^Weight\b/i.test(t) || /B\/F/i.test(t)) continue;
      // Item row?
      let toks = l.items.map((it) => ({ ...it, str: it.str.trim() }));
      // split "10 SSCSK-6X20" style tokens
      if (toks[0] && /^\d{1,3}\s+\S/.test(toks[0].str)) {
        const [a, ...rest] = toks[0].str.split(/\s+/);
        toks = [{ ...toks[0], str: a }, { ...toks[0], x: toks[0].x + 15, str: rest.join(' ') }, ...toks.slice(1)];
      }
      const first = toks[0];
      const isRow = first && /^\d{1,3}$/.test(first.str) && (!cols?.product || first.x < cols.product - 2);
      const qtyX = cols?.qty ?? 9999;
      const nums = toks.filter((k) => NUM.test(k.str.replace(/,/g, '')) && k.x > (cols?.perPcs ?? qtyX) - 30);
      if (isRow) {
        const nameParts = toks.slice(1).filter((k) => !nums.includes(k) && !(cols?.unit && k.x >= cols.unit - 10));
        const unitTok = toks.find((k) => cols?.unit && k.x >= cols.unit - 10 && !NUM.test(k.str));
        const qtyTok = nums.length ? nums.reduce((best, k) => (Math.abs(k.x - qtyX) < Math.abs(best.x - qtyX) ? k : best)) : null;
        const name = nameParts.map((k) => k.str).join(' ').trim();
        const m = name.match(/^([^(]+?)\s*(\(.*)?$/) || [];
        o.items.push({
          sr: Number(first.str),
          item: (m[1] || name).trim(),
          description: (m[2] || '').trim(),
          qty: qtyTok ? Number(qtyTok.str.replace(/,/g, '')) : null,
          unit: unitTok ? unitTok.str : '',
        });
      } else if (o.items.length && toks.length && toks.every((k) => !cols?.qty || k.x < cols.qty - 20)) {
        const last = o.items[o.items.length - 1];
        last.description = (last.description + ' ' + toks.map((k) => k.str).join(' ')).trim();
      }
    }
    // prepared-by = last short line after GSTIN
    const gi = all.findIndex((t) => /^GSTIN/i.test(t));
    if (gi >= 0 && all[gi + 1] && all[gi + 1].length < 30 && !/Rejection/i.test(all[gi + 1])) o.preparedBy = all[gi + 1];
    const key = o.orderNo || 'ORDER-' + (orders.size + 1);
    if (orders.has(key)) {
      const prev = orders.get(key);
      prev.items.push(...o.items);
    } else orders.set(key, o);
  }
  const list = [...orders.values()];
  for (const o of list) {
    o.items.sort((a, b) => a.sr - b.sr);
    for (const it of o.items) {
      it.description = it.description.replace(/\s+/g, ' ').trim();
      // close an unclosed bracket, e.g. "(HALF" -> "(HALF)"
      const open = (it.description.match(/\(/g) || []).length, close = (it.description.match(/\)/g) || []).length;
      if (open > close) it.description += ')'.repeat(open - close);
    }
  }
  return list;
}
