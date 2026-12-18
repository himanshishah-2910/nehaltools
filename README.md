# Nehal Tools – Business Control Center

One login, one dashboard, separate modules:

| Module | What it does |
|---|---|
| **SO → Miracle** | Upload Sales/Purchase Order PDF (or Excel). Every order in the file becomes its own Miracle "WORK" import Excel. Standard Miracle PDFs are read instantly; other formats are read by AI. |
| **Receivables** | Import the receivables report, set credit days & email per party, see due-soon / overdue, send reminder mails (several drafts), optional daily auto-send. |
| **Quotations** | Quotation register, maker-wise folders (Manisha, Nimesh Sir…), personal dashboards, follow-up dates, follow-up mails, party master. |
| **Plating** | Plating OUT / IN with receive + bill check (OK), vendor-wise pending kg, PO slip print, item labels, tax invoices and bill stickers with barcode. |
| **Mail AI** | Gmail inbox on the left, AI assistant (GPT-4o-mini) in the centre, filters on the right (Purchase, Inquiry, Payments…), inquiry register and all contacts. |
| **HR & Payroll** | Biometric dump upload, attendance register (missing punch in red, manual entry), payroll in the same format as the salary sheet, loans/advances, leave & holidays, salary slips, performance report. |
| **Discounts** | Party-wise discount rules (UNBRACO 50% ADDI etc.) imported from Excel and managed here. |
| **Admin** | Users, roles, which modules each user sees, OpenAI key, Gmail app password, company details, Client & Product master. |

## Deploy (GitHub → Vercel → your sub-domain)

1. **Database** – create a free Postgres at [supabase.com](https://supabase.com) (or Neon). Copy the connection string
   (Supabase: *Project Settings → Database → Connection string → Transaction pooler*, port 6543).
2. **Vercel** – *Add New → Project → Import* this GitHub repo. Framework: Next.js (auto).
3. Add these **Environment Variables** in Vercel:
   - `DATABASE_URL` – the connection string from step 1
   - `AUTH_SECRET` – any long random text (keep it secret, don't change it later – it encrypts saved keys)
   - `ADMIN_USERNAME` – first admin login, e.g. `admin`
   - `ADMIN_PASSWORD` – first admin password (change it after first login)
   - `CRON_SECRET` – any random text (protects the daily reminder job)
   - `DB_SCHEMA` – `nehaltools` (all tables are kept in this schema, so the database can be shared with another app)
4. Deploy. Tables are created automatically on first open.
5. **Sub-domain** – Vercel project → *Settings → Domains* → add e.g. `tools.yourdomain.in`, then add the CNAME record Vercel shows at your domain provider.

## First-time setup inside the app

1. Log in with `ADMIN_USERNAME` / `ADMIN_PASSWORD`.
2. **Admin → Integrations**: paste the OpenAI API key (model `gpt-4o-mini`) and the Gmail address + Gmail App Password. Press *Test connection* for both.
   (Gmail: turn on 2-step verification, create an App Password, and enable IMAP in Gmail settings.)
3. **Admin → Company**: check company name, address, GSTIN, bank details (used in mails, invoices, slips).
4. **Admin → Masters**: import the Miracle Client/Product master export.
5. **Admin → Users & Roles**: create users and tick which modules each role/user can see.
6. Import data in each module: receivables report, quotation register, discount sheet, salary sheet + biometric dump.

## Local run

```bash
npm install
cp .env.example .env.local   # fill in DATABASE_URL etc.
npm run dev
```

## Notes

- Saved keys and passwords are encrypted in the database with `AUTH_SECRET`; they are never sent back to the browser.
- The daily job (`/api/cron/daily`, set in `vercel.json`) only sends receivable reminders when *Receivables → Settings → Auto-send* is switched on.
- HR penalty (late) logic is **basic** and highlighted in *HR → Rules*; it will be finalised later.
