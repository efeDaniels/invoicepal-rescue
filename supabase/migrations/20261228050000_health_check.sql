-- OPS-02: a health check that proves the API and the database both answer.
-- Used by uptime monitoring and by the daily keep-alive job. Returns no customer data.
--
-- Free uptime monitors can only call a plain URL, so the public key has to travel in the
-- address (?apikey=...). The API passes that on as a function argument, which is the only
-- reason this function accepts one; it is ignored.
create or replace function public.health(apikey text default null)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object('status', 'ok', 'time', now())
$$;

revoke all on function public.health(text) from public;
grant execute on function public.health(text) to anon, authenticated;
