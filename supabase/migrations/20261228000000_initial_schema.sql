-- InvoicePal database, first migration: the schema exactly as the app was generated.
-- Apply with the Supabase CLI ("supabase db push"), never by pasting into the SQL editor.
-- Every later change to the database is a new file in this folder.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  business_name text,
  email         text,
  address       text,
  currency      text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  updated_at    timestamptz not null default now()
);

create table if not exists public.clients (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (length(trim(name)) > 0),
  company    text,
  email      text,
  address    text,
  created_at timestamptz not null default now()
);

create table if not exists public.invoices (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client_id   uuid not null references public.clients (id) on delete restrict,
  number      text not null check (length(trim(number)) > 0),
  status      text not null default 'draft' check (status in ('draft', 'sent', 'paid')),
  issue_date  date not null default current_date,
  due_date    date not null,
  tax_rate    numeric(5, 2) not null default 0 check (tax_rate >= 0 and tax_rate <= 100),
  notes       text,
  paid_at     timestamptz,
  -- When set, anyone who knows this random token can view the invoice (read-only).
  share_token uuid unique,
  created_at  timestamptz not null default now(),
  unique (user_id, number)
);

create table if not exists public.invoice_items (
  id          uuid primary key default gen_random_uuid(),
  invoice_id  uuid not null references public.invoices (id) on delete cascade,
  description text not null,
  quantity    numeric(12, 2) not null default 1 check (quantity >= 0),
  unit_price  numeric(12, 2) not null default 0 check (unit_price >= 0),
  position    integer not null default 0
);

create index if not exists clients_user_id_idx on public.clients (user_id);
create index if not exists invoices_user_id_idx on public.invoices (user_id);
create index if not exists invoices_client_id_idx on public.invoices (client_id);
create index if not exists invoice_items_invoice_id_idx on public.invoice_items (invoice_id);

-- ---------------------------------------------------------------------------
-- Row Level Security: every user can only see and change their own data.
-- ---------------------------------------------------------------------------

alter table public.profiles      enable row level security;
alter table public.clients       enable row level security;
alter table public.invoices      enable row level security;
alter table public.invoice_items enable row level security;

-- Signed-in users get table access (still filtered by the policies below).
-- Anonymous visitors get no direct table access at all.
revoke all on public.profiles, public.clients, public.invoices, public.invoice_items from anon;
grant select, insert, update, delete
  on public.profiles, public.clients, public.invoices, public.invoice_items
  to authenticated;

drop policy if exists "profiles: owner access" on public.profiles;
create policy "profiles: owner access" on public.profiles
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "clients: owner access" on public.clients;
create policy "clients: owner access" on public.clients
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "invoices: owner access" on public.invoices;
create policy "invoices: owner access" on public.invoices
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    -- an invoice may only point at one of the user's own clients
    and exists (
      select 1 from public.clients c
      where c.id = client_id and c.user_id = (select auth.uid())
    )
  );

drop policy if exists "invoice_items: owner access" on public.invoice_items;
create policy "invoice_items: owner access" on public.invoice_items
  for all to authenticated
  using (
    exists (
      select 1 from public.invoices i
      where i.id = invoice_id and i.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.invoices i
      where i.id = invoice_id and i.user_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- save_invoice: create or update an invoice together with its line items in
-- one transaction. Runs with the caller's permissions, so RLS still applies.
-- ---------------------------------------------------------------------------

create or replace function public.save_invoice(p_id uuid, p_invoice jsonb, p_items jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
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
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) with ordinality as t (item, ord);

  return v_id;
end;
$$;

revoke all on function public.save_invoice(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.save_invoice(uuid, jsonb, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- get_public_invoice: the ONLY way a visitor without an account can read data.
-- It returns a single invoice, and only if the caller knows its share token.
-- It deliberately exposes just the fields printed on the invoice.
-- ---------------------------------------------------------------------------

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
        'address',       p.address,
        'currency',      p.currency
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

revoke all on function public.get_public_invoice(uuid) from public;
grant execute on function public.get_public_invoice(uuid) to anon, authenticated;
