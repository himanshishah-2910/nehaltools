import { handler, requireUser, HttpError } from '@/lib/server/auth';
import { aiJson } from '@/lib/server/ai';
import { listRecords } from '@/lib/server/db';

export const maxDuration = 60;

const SYSTEM = `You convert purchase orders / sales orders / enquiries for a fastener trading company (Nehal Tools, Vadodara) into structured JSON for the Miracle accounting import.
Item codes in Miracle follow this style: UHEX-<dia>X<length> (unbrako/high tensile hex bolt), UALLEN-<d>X<l> (unbrako allen cap screw), SSALLEN-, SSBH- (SS button head), SSCSK-, MSHEX- (MS hex bolt), UNUT-<d> (HT nut), PLW-<d> (plain washer), SPW-<d> (spring washer), UNYLOCKNUT-<d>, BH-, ICSK- etc. Imperial sizes like 3/8X1.
Rules:
- One PDF/text can contain several orders. Return each order separately. Pages that continue an order (B/F, same order number) belong to the same order.
- Keep the customer's own description and part codes in "description".
- If a value is not present, use null. Never invent rates or quantities.
- "item" = the Miracle item code (from the PRODUCT MASTER when it matches, otherwise build it in the style above, e.g. "Hex Bolt M6 x 75 mm Long" + "10.9 HEX BOLT WITH 1 NUT- M6X75" -> "UHEX-6X75").
- "description" = the customer's own description / specification line and part code (e.g. "10.9 HEX BOLT WITH 1 NUT- M6X75" or "(TBFST0000009)"). Leave out HS CODE lines.
- "mrp" = the rate per unit written in the document (or null), "discount" = discount % in the document (or null), "gst" = GST % (or null).
- "uom" in Miracle style: "Nos.", "Set.", "Kgs.", "Mtr.".
Return JSON: {"orders":[{"orderNo":"","date":"dd/mm/yyyy","party":"","poNo":"","status":"","items":[{"sr":1,"item":"","description":"","uom":"Nos.","qty":0,"mrp":null,"discount":null,"gst":null}]}]}`;

export const POST = handler(async (req) => {
  await requireUser('so');
  const { text } = await req.json();
  if (!text || text.trim().length < 20) throw new HttpError(400, 'No readable text found in the file');
  const products = await listRecords('products', {}, { limit: 1500 });
  const names = products.map((p) => p.name).filter(Boolean).join(', ');
  const user = `PRODUCT MASTER (${products.length}): ${names.slice(0, 20000)}\n\nDOCUMENT:\n${text.slice(0, 40000)}`;
  const data = await aiJson(SYSTEM, user, 6000);
  return { orders: data.orders || [] };
});
