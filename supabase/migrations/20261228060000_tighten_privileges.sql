-- SEC-07: signed-in users keep only the four permissions the app uses.
-- Supabase's defaults also gave them TRUNCATE, TRIGGER and REFERENCES on every table.
revoke truncate, trigger, references
  on public.profiles, public.clients, public.invoices, public.invoice_items
  from authenticated, anon;
