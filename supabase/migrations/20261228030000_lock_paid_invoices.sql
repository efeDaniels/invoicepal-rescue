-- DATA-03: a paid invoice is a finished record.
-- Before this, a paid invoice could be edited or deleted with no trace. Now its contents are
-- locked until it is marked as unpaid again, and every invoice records when it last changed.

alter table public.invoices add column if not exists updated_at timestamptz not null default now();

create or replace function public.guard_invoice()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    -- pg_trigger_depth() > 1 means the delete comes from a cascade (the whole account is being
    -- removed), which must still work.
    if old.status = 'paid' and pg_trigger_depth() = 1 then
      raise exception 'A paid invoice cannot be deleted. Mark it as unpaid first.' using errcode = 'P0001';
    end if;
    return old;
  end if;

  -- Staying paid: only the share link may change.
  if old.status = 'paid' and new.status = 'paid'
     and (new.client_id, new.number, new.issue_date, new.due_date, new.tax_rate, new.notes, new.currency, new.paid_at)
         is distinct from
         (old.client_id, old.number, old.issue_date, old.due_date, old.tax_rate, old.notes, old.currency, old.paid_at) then
    raise exception 'This invoice is paid and can no longer be changed. Mark it as unpaid first.' using errcode = 'P0001';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.guard_invoice_items()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_invoice_id uuid := case when tg_op = 'DELETE' then old.invoice_id else new.invoice_id end;
begin
  if pg_trigger_depth() = 1
     and exists (select 1 from public.invoices i where i.id = v_invoice_id and i.status = 'paid') then
    raise exception 'This invoice is paid and can no longer be changed. Mark it as unpaid first.' using errcode = 'P0001';
  end if;
  if tg_op <> 'DELETE' then
    update public.invoices set updated_at = now() where id = v_invoice_id and updated_at < now();
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

revoke all on function public.guard_invoice() from public, anon, authenticated;
revoke all on function public.guard_invoice_items() from public, anon, authenticated;

drop trigger if exists invoices_guard on public.invoices;
create trigger invoices_guard
  before update or delete on public.invoices
  for each row execute function public.guard_invoice();

drop trigger if exists invoice_items_guard on public.invoice_items;
create trigger invoice_items_guard
  before insert or update or delete on public.invoice_items
  for each row execute function public.guard_invoice_items();
