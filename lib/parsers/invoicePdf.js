// Parser for Nehal Tools TAX INVOICE PDFs (Miracle). Used to make bill stickers.
export function parseInvoicePages(pages) {
  const out = [];
  for (const lines of pages) {
    const all = lines.map((l) => l.text);
    if (!all.some((t) => /TAX INVOICE/i.test(t))) continue;
    const inv = { invoiceNo: '', date: '', poNo: '', poDate: '', paymentDays: '', party: '', gstin: '', items: [], billAmount: '' };
    let inItems = false;
    for (let i = 0; i < all.length; i++) {
      const t = all[i];
      let m;
      if ((m = t.match(/Invoice No\s*:\s*(\S+)/i))) inv.invoiceNo = m[1];
      if ((m = t.match(/P\s*O No\s*:\s*(.+)$/i))) inv.poNo = m[1].trim();
      if (/^Date\s*:/i.test(t)) {
        const ds = t.match(/\d{1,2}\/\d{1,2}\/\d{4}/g) || [];
        inv.date = ds[0] || ''; inv.poDate = ds[1] || '';
        const pd = t.match(/Payment\s*:\s*(\d+)/i); if (pd) inv.paymentDays = Number(pd[1]);
      }
      if (/^Billed To/i.test(t) && all[i + 1]) {
        const half = lines[i + 1].items.filter((k) => k.x < 300).map((k) => k.str).join(' ').trim();
        inv.party = half || all[i + 1];
      }
      if (!inv.gstin && (m = t.match(/^GSTIN\s*:\s*(\S+)/i))) inv.gstin = m[1];
      if (/^Sr\b.*Product Name/i.test(t)) { inItems = true; continue; }
      if (/Packed By|Sub Total/i.test(t)) inItems = false;
      if ((m = t.match(/Bill Amount\s+([\d,.]+)/i))) inv.billAmount = Number(m[1].replace(/,/g, ''));
      if (inItems) {
        const r = t.match(/^(\d{1,3})\s+(.+?)\s+(\d{4,8})\s+(\d+\.\d+)\s+(?:(\d+)\s+)?([\d.]+)\s+(NOS|KGS|SET|SETS|PCS|MTR|NO)\s+([\d.]+)(?:\s+([\d.]+))?\s+([\d.]+)$/i);
        if (r) {
          const name = r[2].trim();
          const mm = name.match(/^([^(]+?)\s*(\(.*)?$/) || [];
          inv.items.push({ sr: Number(r[1]), item: (mm[1] || name).trim(), description: (mm[2] || '').trim(), hsn: r[3], gst: Number(r[4]), qty: Number(r[6]), unit: r[7].toUpperCase(), rate: Number(r[8]), disc: r[9] ? Number(r[9]) : 0, amount: Number(r[10]) });
        } else if (inv.items.length && !/^Pkt\s*:/i.test(t) && !/^\d+\.\d+$/.test(t)) {
          inv.items[inv.items.length - 1].description = (inv.items[inv.items.length - 1].description + ' ' + t).trim();
        }
      }
    }
    if (inv.invoiceNo) out.push(inv);
  }
  return out;
}
