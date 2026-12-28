-- SEC-03: limit how much one account can store per row.
-- Before this, the database accepted an 8 MB note, a 10,000-character invoice number and
-- an invoice with 5,000 line items.
--
-- The constraints are added NOT VALID: they apply to every new or changed row straight away,
-- but do not fail the migration if an existing row is already over a limit.

alter table public.profiles
  add constraint profiles_text_limits check (
    char_length(coalesce(business_name, '')) <= 200
    and char_length(coalesce(email, '')) <= 320
    and char_length(coalesce(address, '')) <= 1000
  ) not valid;

alter table public.clients
  add constraint clients_text_limits check (
    char_length(name) <= 200
    and char_length(coalesce(company, '')) <= 200
    and char_length(coalesce(email, '')) <= 320
    and char_length(coalesce(address, '')) <= 1000
  ) not valid;

alter table public.invoices
  add constraint invoices_text_limits check (
    char_length(number) <= 50
    and char_length(coalesce(notes, '')) <= 5000
  ) not valid;

alter table public.invoice_items
  add constraint invoice_items_text_limits check (char_length(description) <= 1000) not valid;

-- At most 200 line items per invoice.
create or replace function public.limit_invoice_items()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if (select count(*) from public.invoice_items it where it.invoice_id = new.invoice_id) >= 200 then
    raise exception 'An invoice can have at most 200 line items.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function public.limit_invoice_items() from public, anon, authenticated;

drop trigger if exists invoice_items_limit on public.invoice_items;
create trigger invoice_items_limit
  before insert on public.invoice_items
  for each row execute function public.limit_invoice_items();
