-- Demo hosting only. This is NOT part of the app and is not a migration.
--
-- The live demo has one shared login that anyone can use, so anyone can change or delete its
-- data, or change its password. This script creates a function that puts the demo account back
-- to a known state, and schedules it every night inside the database (pg_cron, free).
--
-- Run it once in the Supabase SQL Editor of the demo project, after creating the demo user
-- (Authentication -> Users -> Add user, "Auto Confirm User" ticked). Safe to run again.
--
-- The login below is public on purpose: it is printed on the case-study page.

create extension if not exists pg_cron;

create schema if not exists demo;
revoke all on schema demo from public, anon, authenticated;

create or replace function demo.reset()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_email    constant text := 'demo@example.com';
  c_password constant text := 'InvoicePal-demo-1';
  -- Fixed, so the sample public invoice link on the case-study page keeps working.
  c_share    constant uuid := '5f0c7a52-3d1e-4b8a-9c66-2e7d1a4b9f10';
  v_user   uuid;
  v_inv    uuid;
  v_client uuid;
  r        record;
  i        jsonb;
  n        integer;
begin
  select id into v_user from auth.users where email = c_email;
  if v_user is null then
    return 'No user ' || c_email || ' yet. Create it in the dashboard, then run this again.';
  end if;

  -- Put the public password back in case a visitor changed it.
  update auth.users
     set encrypted_password = extensions.crypt(c_password, extensions.gen_salt('bf'))
   where id = v_user;

  -- Paid invoices are locked (DATA-03), so unmark them before clearing everything.
  update public.invoices set status = 'sent', paid_at = null where user_id = v_user and status = 'paid';
  delete from public.invoices where user_id = v_user;
  delete from public.clients where user_id = v_user;

  insert into public.profiles (user_id, business_name, email, address, currency)
  values (v_user, 'Demo Studio', c_email, E'1 Example Street\nSpringfield', 'USD')
  on conflict (user_id) do update
    set business_name = excluded.business_name, email = excluded.email,
        address = excluded.address, currency = excluded.currency, updated_at = now();

  insert into public.clients (user_id, name, company, email, address) values
    (v_user, 'Jonas Weber',  'Northwind Bakery',  'jonas@northwind.example', E'4 Mill Lane\nBristol BS1 4DJ'),
    (v_user, 'Priya Nair',   'Kestrel Robotics',  'priya@kestrel.example',   E'88 Harbour Road\nDublin 2'),
    (v_user, 'Hana Suzuki',  'Lumen Health',      'hana@lumen.example',      E'9 Cedar Court\nPortland, OR 97201'),
    (v_user, 'Tom Okafor',   null,                'tom@okafor.example',      null);

  -- Dates are counted back from today, so the dashboard always shows recent activity:
  -- five paid invoices over the last months, one overdue, one sent and shared, one draft.
  for r in
    select * from (values
      ('INV-0001', 'Jonas Weber', 'paid',  140, 14, 128, 0.00,  false,
       '[{"d":"Website redesign","q":1,"p":3200}]'::jsonb),
      ('INV-0002', 'Priya Nair',  'paid',  110, 30, 85,  20.00, false,
       '[{"d":"Product photography (days)","q":2,"p":450},{"d":"Retouching (images)","q":12,"p":35}]'::jsonb),
      ('INV-0003', 'Tom Okafor',  'paid',  75,  14, 66,  0.00,  false,
       '[{"d":"Consulting (hours)","q":6.5,"p":120}]'::jsonb),
      ('INV-0004', 'Hana Suzuki', 'paid',  48,  14, 37,  8.50,  false,
       '[{"d":"Landing page copy","q":1,"p":900},{"d":"Email sequence (emails)","q":5,"p":140}]'::jsonb),
      ('INV-0005', 'Jonas Weber', 'paid',  20,  14, 6,   0.00,  false,
       '[{"d":"Monthly maintenance","q":1,"p":650},{"d":"Support call (hours)","q":0.25,"p":19.90}]'::jsonb),
      ('INV-0006', 'Priya Nair',  'sent',  45,  14, null, 0.00, false,
       '[{"d":"Packaging mock-ups","q":4,"p":380}]'::jsonb),
      ('INV-0007', 'Hana Suzuki', 'sent',  5,   30, null, 20.00, true,
       '[{"d":"Brand guidelines","q":1,"p":1800},{"d":"Team workshop (hours)","q":3,"p":150}]'::jsonb),
      ('INV-0008', 'Tom Okafor',  'draft', 0,   14, null, 0.00, false,
       '[{"d":"Illustration set (pieces)","q":8,"p":95}]'::jsonb)
    ) as t(number, client, status, issued_ago, due_after, paid_ago, tax, shared, items)
  loop
    select id into v_client from public.clients where user_id = v_user and name = r.client;

    insert into public.invoices (user_id, client_id, number, status, issue_date, due_date, tax_rate, notes, share_token)
    values (v_user, v_client, r.number,
            case when r.status = 'paid' then 'sent' else r.status end,
            current_date - r.issued_ago, current_date - r.issued_ago + r.due_after, r.tax,
            'Thank you for your business.',
            case when r.shared then c_share end)
    returning id into v_inv;

    n := 0;
    for i in select * from jsonb_array_elements(r.items) loop
      insert into public.invoice_items (invoice_id, description, quantity, unit_price, position)
      values (v_inv, i->>'d', (i->>'q')::numeric, (i->>'p')::numeric, n);
      n := n + 1;
    end loop;

    -- Items first, then paid: a paid invoice no longer accepts changes.
    if r.status = 'paid' then
      update public.invoices set status = 'paid', paid_at = now() - make_interval(days => r.paid_ago)
       where id = v_inv;
    end if;
  end loop;

  return 'Demo account reset: 4 clients, 8 invoices.';
end;
$$;

revoke all on function demo.reset() from public, anon, authenticated;

-- Every night at 04:00 UTC. Scheduling under the same name replaces the earlier schedule.
select cron.schedule('demo-reset', '0 4 * * *', 'select demo.reset()');

-- Run it once now.
select demo.reset();
