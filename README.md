# InvoicePal

Simple invoicing for freelancers. Built with React (Vite), Tailwind CSS and Supabase.

- Sign up / log in with email and password
- Manage clients
- Create invoices with line items and tax
- Mark invoices as sent / paid (overdue is worked out automatically from the due date)
- Dashboard with outstanding, overdue and paid totals
- Share an invoice with a public, read-only link (and turn the link off again)
- Print / save any invoice as PDF

## Setup (about 10 minutes)

### 1. Create a Supabase project

1. Go to <https://supabase.com>, create a free account and click **New project**.
2. Wait until the project has finished setting up.

### 2. Create the database tables

The database lives in `supabase/migrations/` and is applied with the Supabase CLI:

```bash
npx supabase link --project-ref <your-project-ref>
npx supabase db push --remote
```

Never paste these files into the SQL Editor by hand: `db push` records which migrations have run.

### 3. Add your keys

1. In Supabase open **Project Settings** → **API** (the keys may be under **API Keys**).
2. In this project, copy `.env.example` to a new file called `.env.local`.
3. Fill in:
   - `VITE_SUPABASE_URL` – the **Project URL**
   - `VITE_SUPABASE_ANON_KEY` – the **anon / publishable** key

> **Never** use the `service_role` / secret key in this app. Anything in a `VITE_` variable is
> visible to every visitor. The anon key is safe to expose because the database rules in
> the migrations (Row Level Security) make sure each user can only reach their own data.

### 4. Run the app

```bash
npm install
npm run dev
```

Open <http://localhost:5173>, sign up, then add your business details under **Settings**.

By default Supabase sends a confirmation email when someone signs up, and the built-in email
service only allows a few emails per hour. While testing you can turn confirmation off under
**Authentication → Sign In / Providers → Email → Confirm email**. Before real users sign up,
turn it back on and set up your own SMTP provider under **Authentication → Emails**.

## Going live

1. Build with `npm run build` and deploy the `dist` folder to a static host. The steps for
   Cloudflare Pages, and everything else about running the app, are in [RUNBOOK.md](RUNBOOK.md).
2. Add the two `VITE_…` variables in your host's environment settings.
3. In Supabase open **Authentication → URL Configuration** and set **Site URL** to your live
   address, so confirmation emails link to the right place.

## How the data is protected

- Every table has Row Level Security turned on: signed-in users can only read and change rows
  they own. Visitors who are not signed in have no table access at all.
- A public invoice link contains a long random token. The only thing a visitor can do is call
  one database function (`get_public_invoice`) that returns that single invoice if the token
  matches. Turning the link off deletes the token, so the old link stops working immediately.

## Project structure

```
supabase/migrations/     Database tables, security rules and functions, one file per change
src/lib/                 Supabase client, data helpers, formatting and totals
src/context/             Login state
src/components/          Layout, shared UI pieces, the printable invoice
src/pages/               One file per screen
```

## Not included (yet)

Password reset, emailing invoices from the app, online payments, and multiple currencies per
account (one currency is chosen in Settings and used everywhere).
