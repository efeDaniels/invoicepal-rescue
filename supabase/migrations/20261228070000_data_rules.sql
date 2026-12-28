-- DATA-05: rules the forms already enforce are now enforced by the database too.
-- Added NOT VALID so existing rows cannot block the migration; they apply to every new or changed row.

alter table public.invoices
  add constraint invoices_due_after_issue check (due_date >= issue_date) not valid,
  -- "paid" always has a payment date, and nothing else does
  add constraint invoices_paid_has_date check ((status = 'paid') = (paid_at is not null)) not valid;

alter table public.invoice_items
  add constraint invoice_items_description_not_blank check (length(trim(description)) > 0) not valid;

alter table public.clients
  add constraint clients_email_format check (email is null or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') not valid;

alter table public.profiles
  add constraint profiles_email_format check (email is null or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') not valid;

-- Only currencies the app offers. Stops codes such as "ZZZ" that no screen can display properly.
alter table public.profiles
  add constraint profiles_currency_known check (currency in ('USD', 'EUR', 'GBP', 'TRY', 'CAD', 'AUD', 'CHF', 'JPY', 'SEK', 'INR')) not valid;

-- save_invoice: an invoice needs at least one line item.
create or replace function public.save_invoice(p_id uuid, p_invoice jsonb, p_items jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) = 0 then
    raise exception 'Add at least one line item.' using errcode = 'P0001';
  end if;

  if p_id is null then
    insert into public.invoices (client_id, number, issue_date, due_date, tax_rate, notes)
    values (
      (p_invoice ->> 'client_id')::uuid,
      p_invoice ->> 'number',
      (p_invoice ->> 'issue_date')::date,
      (p_invoice ->> 'due_date')::date,
      coalesce((p_invoice ->> 'tax_rate')::numeric, 0),
      nullif(p_invoice ->> 'notes', '')
    )
    returning id into v_id;
  else
    update public.invoices
    set client_id  = (p_invoice ->> 'client_id')::uuid,
        number     = p_invoice ->> 'number',
        issue_date = (p_invoice ->> 'issue_date')::date,
        due_date   = (p_invoice ->> 'due_date')::date,
        tax_rate   = coalesce((p_invoice ->> 'tax_rate')::numeric, 0),
        notes      = nullif(p_invoice ->> 'notes', '')
    where id = p_id
    returning id into v_id;

    if v_id is null then
      raise exception 'Invoice not found';
    end if;

    delete from public.invoice_items where invoice_id = v_id;
  end if;

  insert into public.invoice_items (invoice_id, description, quantity, unit_price, position)
  select
    v_id,
    item ->> 'description',
    coalesce((item ->> 'quantity')::numeric, 0),
    coalesce((item ->> 'unit_price')::numeric, 0),
    ord::integer
  from jsonb_array_elements(p_items) with ordinality as t (item, ord);

  return v_id;
end;
$$;
