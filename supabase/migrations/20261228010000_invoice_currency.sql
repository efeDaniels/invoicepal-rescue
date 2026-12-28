-- DATA-01: each invoice keeps the currency it was issued in.
-- Before this, the currency lived only on the account, so changing the setting re-labelled
-- every existing invoice (a shared $7,400.00 invoice became ¥7,400).

alter table public.invoices add column if not exists currency text;

-- Existing invoices take the currency their owner has today.
update public.invoices i
set currency = coalesce((select p.currency from public.profiles p where p.user_id = i.user_id), 'USD')
where i.currency is null;

alter table public.invoices
  alter column currency set not null,
  add constraint invoices_currency_check check (currency ~ '^[A-Z]{3}$');

-- New invoices take the account's currency at the moment they are created.
create or replace function public.set_invoice_currency()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.currency is null then
    new.currency := coalesce((select p.currency from public.profiles p where p.user_id = new.user_id), 'USD');
  end if;
  return new;
end;
$$;

revoke all on function public.set_invoice_currency() from public, anon, authenticated;

drop trigger if exists invoices_set_currency on public.invoices;
create trigger invoices_set_currency
  before insert on public.invoices
  for each row execute function public.set_invoice_currency();

-- The public link reports the invoice's own currency.
create or replace function public.get_public_invoice(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'number',     i.number,
    'status',     i.status,
    'issue_date', i.issue_date,
    'due_date',   i.due_date,
    'tax_rate',   i.tax_rate,
    'currency',   i.currency,
    'notes',      i.notes,
    'client', jsonb_build_object(
      'name',    c.name,
      'company', c.company,
      'email',   c.email,
      'address', c.address
    ),
    'business', (
      select jsonb_build_object(
        'business_name', p.business_name,
        'email',         p.email,
        'address',       p.address
      )
      from public.profiles p
      where p.user_id = i.user_id
    ),
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'description', it.description,
          'quantity',    it.quantity,
          'unit_price',  it.unit_price
        )
        order by it.position
      )
      from public.invoice_items it
      where it.invoice_id = i.id
    ), '[]'::jsonb)
  )
  from public.invoices i
  join public.clients c on c.id = i.client_id
  where p_token is not null
    and i.share_token = p_token;
$$;
