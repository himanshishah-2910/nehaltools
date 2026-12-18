'use client';
// Read any Excel (.xls/.xlsx/.csv) into { sheetName: rows[][] }
export async function readSheets(file) {
  const XLSX = await import('xlsx');
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array', cellDates: false });
  const out = {};
  for (const name of wb.SheetNames) {
    out[name] = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null, blankrows: false });
  }
  return out;
}

export async function sheetText(file) {
  const XLSX = await import('xlsx');
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
  return wb.SheetNames.map((n) => `## Sheet ${n}\n` + XLSX.utils.sheet_to_csv(wb.Sheets[n], { blankrows: false })).join('\n\n');
}

function save(buffer, filename) {
  const blob = buffer instanceof Blob ? buffer : new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
export const saveBlob = save;

// Simple styled export: columns [{key,label,width,num}]
export async function exportTable(filename, sheetName, columns, rows, title) {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sheetName.slice(0, 31));
  let r = 1;
  if (title) {
    ws.mergeCells(1, 1, 1, columns.length);
    ws.getCell(1, 1).value = title;
    ws.getCell(1, 1).font = { bold: true, size: 13 };
    r = 3;
  }
  ws.getRow(r).values = columns.map((c) => c.label);
  ws.getRow(r).eachCell((c) => {
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2D3D' } };
    c.border = { bottom: { style: 'thin' } };
  });
  rows.forEach((row, i) => {
    const xr = ws.getRow(r + 1 + i);
    xr.values = columns.map((c) => (typeof c.value === 'function' ? c.value(row) : row[c.key]));
  });
  columns.forEach((c, i) => { ws.getColumn(i + 1).width = c.width || 16; if (c.num) ws.getColumn(i + 1).numFmt = '#,##0.00'; });
  save(await wb.xlsx.writeBuffer(), filename);
}

// Miracle "WORK" import format (same layout as the Standard Excel Import sheet)
export async function miracleWorkbook(order) {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('WORK');
  const thin = { style: 'thin', color: { argb: 'FF000000' } };
  const border = { top: thin, left: thin, bottom: thin, right: thin };
  const H = [['A', 'Sr.'], ['B', 'MIRACLE ITEM '], ['C', 'Product Description'], ['D', 'UOM'], ['F', 'Qty.'], ['G', 'MRP '], ['H', 'Discount'], ['J', 'RATE '], ['K', 'Value (₹)'], ['L', 'GST'], ['N', 'MRP']];
  for (const [c, v] of H) ws.getCell(c + '1').value = v;
  ws.getCell('L2').value = '%';
  ws.getCell('M2').value = 'Amount';
  ['A1:A2', 'B1:B2', 'C1:C2', 'D1:E2', 'F1:F2', 'G1:G2', 'H1:I2', 'J1:J2', 'L1:M1', 'N1:N2'].forEach((m) => ws.mergeCells(m));
  ws.getCell('K1').value = 'Value (₹)';
  ws.mergeCells('K1:K2');
  for (let r = 1; r <= 2; r++) for (let c = 1; c <= 14; c++) {
    const cell = ws.getCell(r, c);
    cell.font = { bold: true };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = border;
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9E1F2' } };
  }
  order.items.forEach((it, i) => {
    const r = 3 + i;
    const set = (col, v) => { if (v !== null && v !== undefined && v !== '') ws.getCell(col + r).value = v; };
    set('A', i + 1);
    set('B', it.item);
    set('C', it.description);
    set('D', it.uom);
    ws.mergeCells(`D${r}:E${r}`);
    set('F', it.qty);
    set('G', it.mrp);
    set('H', it.discount);
    ws.mergeCells(`H${r}:I${r}`);
    set('J', it.calcRate ?? it.rate);
    set('K', it.value);
    set('L', it.gst);
    set('M', it.gstAmount);
    set('N', it.mrp);
    for (let c = 1; c <= 14; c++) ws.getCell(r, c).border = border;
    ['G', 'J', 'K', 'M', 'N'].forEach((c) => (ws.getCell(c + r).numFmt = '0.00##'));
  });
  const widths = { A: 6, B: 26, C: 42, D: 6, E: 4, F: 10, G: 10, H: 8, I: 4, J: 10, K: 12, L: 6, M: 11, N: 10 };
  Object.entries(widths).forEach(([c, w]) => (ws.getColumn(c).width = w));
  // Second sheet with order header for reference
  const info = wb.addWorksheet('ORDER INFO');
  const rows = [['Order No', order.orderNo], ['Date', order.date], ['Party', order.party], ['City', order.city], ['P.O. No', order.poNo], ['Status', order.status], ['Prepared By', order.preparedBy], ['Source file', order.sourceFile]];
  rows.forEach((r, i) => { info.getCell(i + 1, 1).value = r[0]; info.getCell(i + 1, 1).font = { bold: true }; info.getCell(i + 1, 2).value = r[1] || ''; });
  info.getColumn(1).width = 16; info.getColumn(2).width = 50;
  return wb.xlsx.writeBuffer();
}

export function miracleFileName(order) {
  return `Miracle_${(order.orderNo || 'ORDER').replace(/[^A-Za-z0-9-]+/g, '-')}_${(order.party || '').replace(/[^A-Za-z0-9]+/g, '_').slice(0, 30)}.xlsx`;
}

export async function downloadMiracle(order) {
  save(await miracleWorkbook(order), miracleFileName(order));
}

export async function downloadMiracleZip(orders) {
  const JSZip = (await import('jszip')).default;
  const zip = new JSZip();
  for (const o of orders) zip.file(miracleFileName(o), await miracleWorkbook(o));
  save(await zip.generateAsync({ type: 'blob' }), `Miracle_Import_${new Date().toISOString().slice(0, 10)}.zip`);
}
