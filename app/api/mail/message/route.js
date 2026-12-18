import { handler, requireUser } from '@/lib/server/auth';
import { readMail } from '@/lib/server/mail';

export const maxDuration = 60;

export const GET = handler(async (req) => {
  await requireUser('mail');
  const sp = new URL(req.url).searchParams;
  return await readMail(sp.get('uid'), sp.get('mailbox') || 'INBOX');
});
