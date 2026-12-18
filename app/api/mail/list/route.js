import { handler, requireUser } from '@/lib/server/auth';
import { listMails } from '@/lib/server/mail';

export const maxDuration = 60;

// ?q=<gmail search>&mailbox=INBOX|ALL|SENT&limit=40&before=<uid>
export const GET = handler(async (req) => {
  await requireUser('mail');
  const sp = new URL(req.url).searchParams;
  return await listMails({ query: sp.get('q') || '', mailbox: sp.get('mailbox') || 'INBOX', limit: Math.min(Number(sp.get('limit') || 40), 200), before: sp.get('before') });
});
