import { handler, requireUser } from '@/lib/server/auth';
import { readMail } from '@/lib/server/mail';

export const maxDuration = 60;

export const GET = handler(async (req) => {
  await requireUser('mail');
  const sp = new URL(req.url).searchParams;
  const a = await readMail(sp.get('uid'), sp.get('mailbox') || 'INBOX', Number(sp.get('i') || 0));
  return new Response(a.content, {
    headers: {
      'Content-Type': a.contentType || 'application/octet-stream',
      'Content-Disposition': `inline; filename="${encodeURIComponent(a.filename || 'file')}"`,
    },
  });
});
