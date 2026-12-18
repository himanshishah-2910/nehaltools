import { handler, requireUser, HttpError } from '@/lib/server/auth';
import { sendMail } from '@/lib/server/mail';

export const maxDuration = 60;

// body: {to, cc, subject, html|text, inReplyTo, references}
export const POST = handler(async (req) => {
  await requireUser(['mail', 'receivables', 'quotations']);
  const b = await req.json();
  if (!b.to) throw new HttpError(400, 'To address is required');
  if (!b.subject) throw new HttpError(400, 'Subject is required');
  return await sendMail(b);
});
