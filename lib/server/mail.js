import { ImapFlow } from 'imapflow';
import nodemailer from 'nodemailer';
import { simpleParser } from 'mailparser';
import { getSetting } from './db';
import { HttpError } from './auth';

export async function mailConfig() {
  const user = await getSetting('gmail_user', '');
  const pass = await getSetting('gmail_app_password', '');
  const fromName = await getSetting('mail_from_name', 'Nehal Tools');
  if (!user || !pass) throw new HttpError(400, 'Gmail ID and App Password are not set. Admin → Integrations.');
  return { user, pass: String(pass).replace(/\s+/g, ''), fromName };
}

export async function sendMail({ to, cc, bcc, subject, html, text, inReplyTo, references, attachments }) {
  const cfg = await mailConfig();
  if (!to) throw new HttpError(400, 'Recipient email is missing');
  const t = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: cfg.user, pass: cfg.pass } });
  const info = await t.sendMail({
    from: `"${cfg.fromName}" <${cfg.user}>`, to, cc, bcc, subject, html, text, inReplyTo, references, attachments,
  });
  return { messageId: info.messageId };
}

async function withImap(fn) {
  const cfg = await mailConfig();
  const client = new ImapFlow({ host: 'imap.gmail.com', port: 993, secure: true, auth: { user: cfg.user, pass: cfg.pass }, logger: false });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.logout().catch(() => {});
  }
}

const addr = (a) => (a?.value || a || []).map((x) => ({ name: x.name || '', address: x.address || '' }));

// query = Gmail search syntax (e.g. 'subject:(enquiry OR rfq)'), mailbox INBOX or ALL
export async function listMails({ query = '', mailbox = 'INBOX', limit = 40, before } = {}) {
  return withImap(async (client) => {
    const box = mailbox === 'ALL' ? '[Gmail]/All Mail' : mailbox === 'SENT' ? '[Gmail]/Sent Mail' : 'INBOX';
    await client.mailboxOpen(box, { readOnly: true });
    let uids;
    if (query) uids = await client.search({ gmraw: query }, { uid: true });
    else uids = await client.search({ all: true }, { uid: true });
    uids = (uids || []).sort((a, b) => b - a);
    if (before) uids = uids.filter((u) => u < Number(before));
    const pick = uids.slice(0, limit);
    const total = uids.length;
    if (!pick.length) return { items: [], total, mailbox: box };
    const items = [];
    for await (const m of client.fetch(pick.join(','), { uid: true, envelope: true, flags: true, internalDate: true, labels: true }, { uid: true })) {
      items.push({
        uid: m.uid,
        subject: m.envelope?.subject || '(no subject)',
        from: (m.envelope?.from || []).map((x) => ({ name: x.name || '', address: x.address || '' })),
        to: (m.envelope?.to || []).map((x) => ({ name: x.name || '', address: x.address || '' })),
        date: m.internalDate,
        seen: m.flags?.has('\\Seen'),
        labels: m.labels ? Array.from(m.labels) : [],
        messageId: m.envelope?.messageId,
      });
    }
    items.sort((a, b) => b.uid - a.uid);
    return { items, total, mailbox: box };
  });
}

export async function readMail(uid, mailbox = 'INBOX', withAttachmentIndex) {
  return withImap(async (client) => {
    const box = mailbox === 'ALL' ? '[Gmail]/All Mail' : mailbox === 'SENT' ? '[Gmail]/Sent Mail' : 'INBOX';
    await client.mailboxOpen(box, { readOnly: true });
    const m = await client.fetchOne(String(uid), { source: true, internalDate: true }, { uid: true });
    if (!m) throw new HttpError(404, 'Mail not found');
    const p = await simpleParser(m.source);
    if (withAttachmentIndex !== undefined) {
      const a = p.attachments[withAttachmentIndex];
      if (!a) throw new HttpError(404, 'Attachment not found');
      return a;
    }
    return {
      uid: Number(uid),
      subject: p.subject || '(no subject)',
      from: addr(p.from),
      to: addr(p.to),
      cc: addr(p.cc),
      date: p.date || m.internalDate,
      messageId: p.messageId,
      references: p.references,
      text: p.text || '',
      html: p.html || '',
      attachments: p.attachments.map((a, i) => ({ index: i, filename: a.filename || 'file', size: a.size, contentType: a.contentType })),
    };
  });
}

export async function testMail() {
  const cfg = await mailConfig();
  await withImap(async (c) => { await c.mailboxOpen('INBOX', { readOnly: true }); });
  const t = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: cfg.user, pass: cfg.pass } });
  await t.verify();
  return { ok: true, user: cfg.user };
}
