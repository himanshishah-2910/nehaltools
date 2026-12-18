import { handler, requireUser, HttpError } from '@/lib/server/auth';
import { aiJson } from '@/lib/server/ai';

export const maxDuration = 60;

const PROMPTS = {
  inquiry: `You read a customer e-mail sent to a fastener supplier (Nehal Tools). Decide if it is an enquiry / RFQ / request for quotation.
Return JSON: {"isInquiry":true|false,"company":"","contactPerson":"","phone":"","email":"","items":[{"description":"","size":"","qty":null,"uom":""}],"summary":"one line"}. Use null when not present. Do not invent items.`,
  classify: `Classify each e-mail for a fastener trading company into one of: Inquiry, Purchase Order, Payment, Quotation, Invoice/Bill, Delivery, Other. Return JSON {"results":[{"uid":0,"category":"","party":""}]}.`,
};

export const POST = handler(async (req) => {
  await requireUser();
  const { kind, text } = await req.json();
  if (!PROMPTS[kind]) throw new HttpError(400, 'Unknown kind');
  return await aiJson(PROMPTS[kind], String(text || '').slice(0, 30000), 3000);
});
