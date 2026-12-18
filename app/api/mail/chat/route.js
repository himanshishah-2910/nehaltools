import { handler, requireUser } from '@/lib/server/auth';
import { chatCompletion } from '@/lib/server/ai';
import { listMails, readMail } from '@/lib/server/mail';
import { getSetting } from '@/lib/server/db';

export const maxDuration = 60;

const TOOLS = [
  { type: 'function', function: { name: 'search_mails', description: 'Search the Gmail mailbox. Use Gmail search syntax, e.g. "from:godrej newer_than:7d", "subject:(enquiry OR rfq)", "has:attachment after:2026/12/01".', parameters: { type: 'object', properties: { query: { type: 'string' }, mailbox: { type: 'string', enum: ['INBOX', 'ALL', 'SENT'] }, limit: { type: 'number' } }, required: ['query'] } } },
  { type: 'function', function: { name: 'read_mail', description: 'Read the full text of one mail by uid.', parameters: { type: 'object', properties: { uid: { type: 'number' }, mailbox: { type: 'string' } }, required: ['uid'] } } },
  { type: 'function', function: { name: 'prepare_draft', description: 'Prepare an e-mail draft for the user to review. It is NOT sent; the user presses Send in the screen.', parameters: { type: 'object', properties: { to: { type: 'string' }, cc: { type: 'string' }, subject: { type: 'string' }, body: { type: 'string', description: 'plain text body' }, reply_to_uid: { type: 'number' } }, required: ['to', 'subject', 'body'] } } },
];

export const POST = handler(async (req) => {
  const user = await requireUser('mail');
  const { messages = [], context } = await req.json();
  const company = await getSetting('company', {});
  const sys = `You are the mail assistant of ${company.name || 'Nehal Tools'} (fastener / nut-bolt trading company, Vadodara). Today is ${new Date().toISOString().slice(0, 10)}. The user is ${user.name}.
You help read, search, summarise, classify and reply to mails. Answer short and clear, in the language the user writes (English, Gujarati or Hindi).
When the user wants to send or reply, call prepare_draft — never claim a mail was sent; the user must press Send.
Sign mails as: Regards, ${company.signature || company.name || 'Nehal Tools'}.
${context ? 'Currently open mail (uid ' + context.uid + '):\nFrom: ' + context.from + '\nSubject: ' + context.subject + '\n' + String(context.text || '').slice(0, 6000) : ''}`;
  const convo = [{ role: 'system', content: sys }, ...messages.slice(-16)];
  let draft = null;
  const steps = [];
  for (let i = 0; i < 6; i++) {
    const msg = await chatCompletion({ messages: convo, tools: TOOLS, max_tokens: 1500, temperature: 0.3 });
    convo.push(msg);
    if (!msg.tool_calls?.length) return { reply: msg.content, draft, steps };
    for (const tc of msg.tool_calls) {
      let result;
      try {
        const args = JSON.parse(tc.function.arguments || '{}');
        if (tc.function.name === 'search_mails') {
          steps.push('Searched: ' + args.query);
          const r = await listMails({ query: args.query, mailbox: args.mailbox || 'ALL', limit: Math.min(args.limit || 15, 30) });
          result = { total: r.total, mails: r.items.map((m) => ({ uid: m.uid, date: m.date, from: m.from.map((f) => `${f.name} <${f.address}>`).join(', '), subject: m.subject })) };
        } else if (tc.function.name === 'read_mail') {
          steps.push('Read mail ' + args.uid);
          const m = await readMail(args.uid, args.mailbox || 'ALL');
          result = { uid: m.uid, from: m.from, to: m.to, date: m.date, subject: m.subject, attachments: m.attachments.map((a) => a.filename), text: m.text.slice(0, 8000), messageId: m.messageId };
        } else if (tc.function.name === 'prepare_draft') {
          draft = args;
          result = { ok: true, note: 'Draft shown to the user for review' };
        }
      } catch (e) {
        result = { error: e.message };
      }
      convo.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(result).slice(0, 12000) });
    }
  }
  return { reply: 'I could not finish this request, please try a shorter question.', draft, steps };
});
