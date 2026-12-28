-- REL-03: calculate dashboard totals in the database.
-- Before this, the browser downloaded every invoice and added them up, but the API returns
-- at most 1,000 rows per request, so totals were silently wrong for larger accounts.

-- Total of one invoice, to the cent. round(numeric, 2) rounds halves away from zero, which for
-- these non-negative amounts is the same round-half-up the app uses (src/lib/format.js).
create or replace function public.invoice_total(inv public.invoices)
returns numeric
language sql
stable
security invoker
set search_path = ''
as $$
  select s.subtotal + round(s.subtotal * inv.tax_rate / 100, 2)
  from (
    select coalesce(sum(round(it.quantity * it.unit_price, 2)), 0) as subtotal
    from public.invoice_items it
    where it.invoice_id = inv.id
  ) s
$$;

-- Everything the dashboard shows, for the signed-in user only (row-level security applies).
-- p_today and p_tz come from the user's device so that "overdue" and "this month" match
-- their calendar, not the server's.
create or replace function public.dashboard_stats(p_today date, p_tz text default 'UTC')
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with settings as (
    select
      coalesce((select p.currency from public.profiles p where p.user_id = (select auth.uid())), 'USD') as currency,
      case when exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p_tz) then p_tz else 'UTC' end as tz
  ),
  inv as (
    select
      i.status,
      i.currency = s.currency as counted,
      i.status = 'sent' and i.due_date < p_today as overdue,
      public.invoice_total(i) as total,
      date_trunc('month', coalesce(i.paid_at, i.created_at) at time zone s.tz)::date as paid_month,
      date_trunc('month', now() at time zone s.tz)::date as this_month
    from public.invoices i
    cross join settings s
    where i.user_id = (select auth.uid())
  ),
  months as (
    select (date_trunc('month', now() at time zone s.tz) - make_interval(months => n))::date as month
    from settings s, generate_series(5, 0, -1) as n
  )
  select jsonb_build_object(
    'currency',          (select currency from settings),
    'invoice_count',     (select count(*) from inv),
    'other_currencies',  (select count(*) from inv where not counted),
    'drafts',            (select count(*) from inv where counted and status = 'draft'),
    'outstanding',       (select coalesce(sum(total), 0) from inv where counted and status = 'sent'),
    'outstanding_count', (select count(*) from inv where counted and status = 'sent'),
    'overdue',           (select coalesce(sum(total), 0) from inv where counted and overdue),
    'overdue_count',     (select count(*) from inv where counted and overdue),
    'paid_total',        (select coalesce(sum(total), 0) from inv where counted and status = 'paid'),
    'paid_count',        (select count(*) from inv where counted and status = 'paid'),
    'paid_this_month',   (select coalesce(sum(total), 0) from inv where counted and status = 'paid' and paid_month = this_month),
    'months', (
      select jsonb_agg(
        jsonb_build_object(
          'month', to_char(m.month, 'YYYY-MM'),
          'total', (select coalesce(sum(total), 0) from inv where counted and status = 'paid' and paid_month = m.month)
        )
        order by m.month
      )
      from months m
    )
  )
$$;

revoke all on function public.invoice_total(public.invoices) from public, anon;
revoke all on function public.dashboard_stats(date, text) from public, anon;
grant execute on function public.invoice_total(public.invoices) to authenticated;
grant execute on function public.dashboard_stats(date, text) to authenticated;
