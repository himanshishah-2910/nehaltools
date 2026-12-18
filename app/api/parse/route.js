import { handler, requireUser, HttpError } from '@/lib/server/auth';
import { pdfToLines, pagesToText } from '@/lib/parsers/pdfLines';
import { parseSoPages } from '@/lib/parsers/soPdf';
import { parseInvoicePages } from '@/lib/parsers/invoicePdf';

export const runtime = 'nodejs';
export const maxDuration = 60;

// multipart: file, kind = so | invoice | text
export const POST = handler(async (req) => {
  await requireUser();
  const form = await req.formData();
  const file = form.get('file');
  const kind = form.get('kind') || 'so';
  if (!file || typeof file === 'string') throw new HttpError(400, 'No file uploaded');
  const buf = Buffer.from(await file.arrayBuffer());
  if (!/pdf/i.test(file.type) && !/\.pdf$/i.test(file.name)) throw new HttpError(400, 'Please upload a PDF file');
  const pages = await pdfToLines(buf);
  const text = pagesToText(pages);
  if (kind === 'invoice') return { invoices: parseInvoicePages(pages), text };
  if (kind === 'text') return { text };
  const orders = parseSoPages(pages).filter((o) => o.items.length);
  return { orders, text, pages: pages.length };
});
