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

// Miracle import file, built on the exact template Nehal Tools gave (sheets "MAIN " and "WORK").
let _tpl = null;
async function templateBuffer() {
  if (!_tpl) {
    const r = await fetch('/templates/miracle-template.xlsx');
    if (!r.ok) throw new Error('Miracle template not found');
    _tpl = await r.arrayBuffer();
  }
  return _tpl.slice(0);
}
const blank = (v) => v === null || v === undefined || v === '' || (typeof v === 'number' && isNaN(v));
const numOrText = (v) => (blank(v) ? null : isNaN(Number(v)) ? v : Number(v));
function copyRowStyle(ws, fromRow, toRow, lastCol) {
  const src = ws.getRow(fromRow), dst = ws.getRow(toRow);
  for (let c = 1; c <= lastCol; c++) dst.getCell(c).style = JSON.parse(JSON.stringify(src.getCell(c).style || {}));
  if (src.height) dst.height = src.height;
}
const dmyText = (iso) => { if (!iso) return ''; const [y, m, d] = String(iso).slice(0, 10).split('-'); return d ? `${d}/${m}/${y}` : String(iso); };

export async function miracleWorkbook(order, company = {}) {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await templateBuffer());
  const work = wb.getWorksheet('WORK');
  const main = wb.worksheets.find((w) => w.name.trim() === 'MAIN');
  const items = order.items || [];

  // ---------- WORK (the sheet uploaded to Miracle) ----------
  items.forEach((it, i) => {
    const r = 3 + i;
    if (r > 3) { copyRowStyle(work, 3, r, 14); work.mergeCells(`D${r}:E${r}`); work.mergeCells(`H${r}:I${r}`); }
    const set = (col, v) => { work.getCell(col + r).value = blank(v) ? null : v; };
    set('A', i + 1);
    set('B', it.item);
    set('C', it.description);
    set('D', it.uom);
    set('F', numOrText(it.qty));
    set('G', numOrText(it.mrp));
    set('H', numOrText(it.discount));
    set('J', numOrText(it.rate));
    set('K', it.value);
    set('L', numOrText(it.gst));
    set('M', it.gstAmount);
    set('N', numOrText(it.mrp));
  });

  // ---------- MAIN (order as received) ----------
  if (main) {
    const party = [order.party, order.city].filter(Boolean).join('\n');
    main.getCell('B1').value = party || null;
    main.getCell('A2').value = order.docType ? order.docType.toLowerCase().replace(/\b\w/g, (x) => x.toUpperCase()) : 'Sales Order';
    main.getCell('J2').value = ':  ' + (order.poNo || '');
    main.getCell('H3').value = 'PO Date.      : ' + dmyText(order.date);
    main.getCell('A4').value = company.name ? company.name : 'Nehal Tools';
    main.getCell('A5').value = [company.address, company.phone ? 'Tel : ' + company.phone : '', company.email ? 'E-mail : ' + company.email : ''].filter(Boolean).join('\n') || null;
    main.getCell('D4').value = order.party || null;
    main.getCell('D5').value = order.city || null;
    main.getCell('H5').value = 'Project Name    : \nStatus               : ' + (order.status || '');
    main.getCell('A6').value = 'GSTIN No. : ' + (company.gstin || '24AASPL6861E1ZF');
    main.getCell('H6').value = 'SO No.               : ' + (order.orderNo || '');
    items.forEach((it, i) => {
      const r = 10 + i * 2;
      if (i > 0) {
        copyRowStyle(main, 10, r, 12); copyRowStyle(main, 11, r + 1, 12);
        for (const rr of [r, r + 1]) { main.mergeCells(`C${rr}:D${rr}`); main.mergeCells(`G${rr}:H${rr}`); main.mergeCells(`I${rr}:J${rr}`); }
      }
      const set = (col, v, row = r) => { main.getCell(col + row).value = blank(v) ? null : v; };
      set('A', i + 1);
      set('B', it.item);
      set('C', it.uom);
      set('E', numOrText(it.qty));
      set('F', numOrText(it.mrp));
      set('G', numOrText(it.discount));
      set('I', it.value);
      set('K', numOrText(it.gst));
      set('L', it.gstAmount);
      set('B', it.description, r + 1);
    });
  }
  return wb.xlsx.writeBuffer();
}

export function miracleFileName(order) {
  return `Miracle_${(order.orderNo || 'ORDER').replace(/[^A-Za-z0-9-]+/g, '-')}_${(order.party || '').replace(/[^A-Za-z0-9]+/g, '_').slice(0, 30)}.xlsx`;
}

export async function downloadMiracle(order, company) {
  save(await miracleWorkbook(order, company), miracleFileName(order));
}

export async function downloadMiracleZip(orders, company) {
  const JSZip = (await import('jszip')).default;
  const zip = new JSZip();
  for (const o of orders) zip.file(miracleFileName(o), await miracleWorkbook(o, company));
  save(await zip.generateAsync({ type: 'blob' }), `Miracle_Import_${new Date().toISOString().slice(0, 10)}.zip`);
}
