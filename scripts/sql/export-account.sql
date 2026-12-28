-- Everything one account owns, as a single JSON document.
-- Use for a "send me my data" request. Run as the database owner:
--   psql "$SUPABASE_DB_URL" -At -v email=person@example.com -f scripts/sql/export-account.sql > export.json
select jsonb_pretty(jsonb_build_object(
  'exported_at', now(),
  'account', jsonb_build_object('email', u.email, 'created_at', u.created_at),
  'business', (select to_jsonb(p) - 'user_id' from public.profiles p where p.user_id = u.id),
  'clients', coalesce((select jsonb_agg(to_jsonb(c) - 'user_id' order by c.created_at) from public.clients c where c.user_id = u.id), '[]'::jsonb),
  'invoices', coalesce((
    select jsonb_agg(
      (to_jsonb(i) - 'user_id' - 'share_token')
        || jsonb_build_object('items', coalesce((select jsonb_agg(to_jsonb(it) - 'invoice_id' order by it.position) from public.invoice_items it where it.invoice_id = i.id), '[]'::jsonb))
      order by i.created_at)
    from public.invoices i where i.user_id = u.id), '[]'::jsonb)
))
from auth.users u
where u.email = :'email';
