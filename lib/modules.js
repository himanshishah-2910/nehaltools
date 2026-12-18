// Shared module registry (used by both server and browser)
export const MODULES = [
  { key: 'so', name: 'Miracle SO Converter', short: 'SO → Miracle', icon: 'convert', path: '/so-converter', desc: 'Sales / Purchase Order PDF to Miracle import Excel' },
  { key: 'receivables', name: 'Receivables & Reminders', short: 'Receivables', icon: 'rupee', path: '/receivables', desc: 'Credit, due dates and payment reminder mails' },
  { key: 'quotations', name: 'Quotation Management', short: 'Quotations', icon: 'quote', path: '/quotations', desc: 'Quotations, makers, follow-ups and party master' },
  { key: 'plating', name: 'Plating In / Out', short: 'Plating', icon: 'plating', path: '/plating', desc: 'Plating out/in, slips, labels, stickers and invoices' },
  { key: 'mail', name: 'Mail Automation (AI)', short: 'Mail AI', icon: 'mail', path: '/mail', desc: 'Inbox, AI assistant, filters, inquiries and contacts' },
  { key: 'hr', name: 'HR & Payroll', short: 'HR', icon: 'hr', path: '/hr', desc: 'Attendance, payroll, loans, leave, slips and performance' },
  { key: 'discounts', name: 'Discount Management', short: 'Discounts', icon: 'tag', path: '/discounts', desc: 'Party-wise discount rules' },
  { key: 'masters', name: 'Masters', short: 'Masters', icon: 'db', path: '/admin?tab=masters', desc: 'Client master and product master' },
];

export const MODULE_KEYS = MODULES.map((m) => m.key);

// Which module a data collection belongs to (for permissions). '*' = any logged-in user may read.
export const COLLECTIONS = {
  so_conversions: { module: 'so' },
  recv_parties: { module: 'receivables' },
  recv_bills: { module: 'receivables' },
  recv_logs: { module: 'receivables' },
  mail_templates: { module: ['receivables', 'quotations', 'mail'] },
  quotations: { module: 'quotations' },
  qt_makers: { module: 'quotations' },
  plating_orders: { module: 'plating' },
  plating_vendors: { module: 'plating' },
  label_sets: { module: 'plating' },
  invoices: { module: 'plating' },
  mail_contacts: { module: 'mail' },
  inquiries: { module: 'mail' },
  mail_filters: { module: 'mail' },
  employees: { module: 'hr' },
  attendance: { module: 'hr' },
  payroll: { module: 'hr' },
  loans: { module: 'hr' },
  leaves: { module: 'hr' },
  holidays: { module: 'hr' },
  discounts: { module: 'discounts' },
  clients: { module: 'masters', readAll: true },
  products: { module: 'masters', readAll: true },
};

export function canUse(user, moduleKey) {
  if (!user) return false;
  if (user.isAdmin) return true;
  const list = Array.isArray(moduleKey) ? moduleKey : [moduleKey];
  return list.some((k) => (user.modules || []).includes(k));
}
