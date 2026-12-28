// Audit probe: can one account (or a visitor with no account) reach another account's data?
// Runs against LOCAL Supabase only. "Alice" is the victim, "Bob" is the attacker.
// Each check prints BLOCKED (good) or ALLOWED (a finding), plus what the server answered.
//
// Usage: node audit/probe-access.mjs

import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const env = Object.fromEntries(
  readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]),
)
const url = env.VITE_SUPABASE_URL
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)) throw new Error('local only')
const mk = () => createClient(url, env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false } })

const alice = mk(), bob = mk(), anon = mk()
const a = (await alice.auth.signInWithPassword({ email: 'alice@example.com', password: 'local-demo-alice-1' })).data.user
const b = (await bob.auth.signInWithPassword({ email: 'bob@example.com', password: 'local-demo-bob-1' })).data.user
if (!a || !b) throw new Error('seed accounts missing: run node scripts/seed.mjs')

const aInv = (await alice.from('invoices').select('*, invoice_items(*)').order('number')).data
const aCli = (await alice.from('clients').select('*').order('name')).data
const bInv = (await bob.from('invoices').select('*, invoice_items(*)').order('number')).data
const target = aInv[0], targetItem = target.invoice_items[0], bobOwn = bInv[0]
const snapshot = JSON.stringify((await alice.from('invoices').select('*, invoice_items(*)').order('number')).data)

const results = []
// ok=true means the attack was stopped.
function record(id, what, blocked, detail) {
  results.push({ id, what, verdict: blocked ? 'BLOCKED' : 'ALLOWED', detail })
}
const rows = (r) => (r.error ? `error ${r.error.code}: ${r.error.message}` : `${(r.data ?? []).length} rows`)
const none = (r) => Boolean(r.error) || (r.data ?? []).length === 0

// ---- Visitor with no account -------------------------------------------------
for (const t of ['profiles', 'clients', 'invoices', 'invoice_items']) {
  const r = await anon.from(t).select('*')
  record(`anon-read-${t}`, `Visitor reads table ${t}`, none(r), rows(r))
}
{
  const r = await anon.from('clients').insert({ name: 'x', user_id: a.id }).select()
  record('anon-insert-client', 'Visitor inserts a client into Alice\'s account', none(r), rows(r))
  const s = await anon.rpc('save_invoice', { p_id: target.id, p_invoice: { client_id: target.client_id, number: 'HACK', issue_date: '2026-01-01', due_date: '2026-01-02' }, p_items: [] })
  record('anon-save-invoice', 'Visitor calls save_invoice on Alice\'s invoice', Boolean(s.error), s.error ? `error ${s.error.code}: ${s.error.message}` : `returned ${s.data}`)
  const g = await anon.rpc('get_public_invoice', { p_token: crypto.randomUUID() })
  record('anon-random-token', 'Visitor opens a share link with a random token', g.data == null, JSON.stringify(g.data ?? g.error?.message))
  const n = await anon.rpc('get_public_invoice', { p_token: null })
  record('anon-null-token', 'Visitor calls the share function with an empty token', n.data == null, JSON.stringify(n.data ?? n.error?.message))
}

// ---- Bob (signed in) against Alice ---------------------------------------------
{
  let r = await bob.from('invoices').select('*').eq('id', target.id)
  record('bob-read-invoice', 'Bob reads Alice\'s invoice by its id', none(r), rows(r))
  r = await bob.from('invoices').select('*')
  record('bob-list-invoices', 'Bob lists all invoices (should only see his own)', (r.data ?? []).every((i) => i.user_id === b.id), `${r.data?.length} rows, all his own: ${(r.data ?? []).every((i) => i.user_id === b.id)}`)
  r = await bob.from('clients').select('*').eq('id', aCli[0].id)
  record('bob-read-client', 'Bob reads Alice\'s client by its id', none(r), rows(r))
  r = await bob.from('invoice_items').select('*').eq('invoice_id', target.id)
  record('bob-read-items', 'Bob reads the line items of Alice\'s invoice', none(r), rows(r))
  r = await bob.from('profiles').select('*').eq('user_id', a.id)
  record('bob-read-profile', 'Bob reads Alice\'s business profile', none(r), rows(r))
  r = await bob.from('invoices').select('id, clients(*), invoice_items(*)').eq('id', target.id)
  record('bob-read-embedded', 'Bob reads Alice\'s invoice through a joined query', none(r), rows(r))

  r = await bob.from('invoices').update({ status: 'paid', notes: 'changed by bob' }).eq('id', target.id).select()
  record('bob-update-invoice', 'Bob changes Alice\'s invoice', none(r), rows(r))
  r = await bob.from('invoices').delete().eq('id', target.id).select()
  record('bob-delete-invoice', 'Bob deletes Alice\'s invoice', none(r), rows(r))
  r = await bob.from('invoice_items').update({ unit_price: 0.01 }).eq('id', targetItem.id).select()
  record('bob-update-item', 'Bob changes a price on Alice\'s invoice', none(r), rows(r))
  r = await bob.from('invoice_items').delete().eq('invoice_id', target.id).select()
  record('bob-delete-items', 'Bob deletes Alice\'s line items', none(r), rows(r))
  r = await bob.from('invoice_items').insert({ invoice_id: target.id, description: 'injected', quantity: 1, unit_price: 9999 }).select()
  record('bob-insert-item', 'Bob adds a line item to Alice\'s invoice', none(r), rows(r))
  r = await bob.from('clients').update({ email: 'bob@evil.example' }).eq('id', aCli[0].id).select()
  record('bob-update-client', 'Bob changes Alice\'s client', none(r), rows(r))
  r = await bob.from('clients').delete().eq('id', aCli[2].id).select()
  record('bob-delete-client', 'Bob deletes Alice\'s client', none(r), rows(r))
  r = await bob.from('profiles').update({ business_name: 'Owned by Bob' }).eq('user_id', a.id).select()
  record('bob-update-profile', 'Bob changes Alice\'s business profile', none(r), rows(r))
  r = await bob.from('profiles').upsert({ user_id: a.id, business_name: 'Owned by Bob' }).select()
  record('bob-upsert-profile', 'Bob overwrites Alice\'s profile with an upsert', none(r), rows(r))

  r = await bob.from('clients').insert({ name: 'planted', user_id: a.id }).select()
  record('bob-insert-client-as-alice', 'Bob creates a client inside Alice\'s account', none(r), rows(r))
  r = await bob.from('invoices').insert({ user_id: a.id, client_id: aCli[0].id, number: 'PLANT-1', due_date: '2027-01-01' }).select()
  record('bob-insert-invoice-as-alice', 'Bob creates an invoice inside Alice\'s account', none(r), rows(r))
  r = await bob.from('invoices').insert({ client_id: aCli[0].id, number: 'XREF-1', due_date: '2027-01-01' }).select()
  record('bob-invoice-alice-client', 'Bob creates his own invoice pointing at Alice\'s client', none(r), rows(r))
  r = await bob.from('invoices').update({ client_id: aCli[0].id }).eq('id', bobOwn.id).select()
  record('bob-repoint-client', 'Bob re-points his invoice at Alice\'s client', none(r), rows(r))
  r = await bob.from('invoices').update({ user_id: a.id }).eq('id', bobOwn.id).select()
  record('bob-give-invoice', 'Bob moves his invoice into Alice\'s account', none(r), rows(r))
  r = await bob.from('invoice_items').update({ invoice_id: target.id }).eq('id', bobOwn.invoice_items[0].id).select()
  record('bob-move-item', 'Bob moves his line item onto Alice\'s invoice', none(r), rows(r))

  let s = await bob.rpc('save_invoice', { p_id: target.id, p_invoice: { client_id: target.client_id, number: 'HACK', issue_date: '2026-01-01', due_date: '2026-01-02' }, p_items: [] })
  record('bob-save-invoice', 'Bob overwrites Alice\'s invoice through save_invoice', Boolean(s.error), s.error ? `error: ${s.error.message}` : `returned ${s.data}`)
  s = await bob.rpc('save_invoice', { p_id: null, p_invoice: { client_id: aCli[0].id, number: 'XREF-2', issue_date: '2026-01-01', due_date: '2026-01-02' }, p_items: [] })
  record('bob-save-invoice-alice-client', 'Bob creates an invoice for Alice\'s client through save_invoice', Boolean(s.error), s.error ? `error: ${s.error.message}` : `returned ${s.data}`)

  // Steal a share link: set Bob's token to Alice's existing token.
  const shared = aInv.find((i) => i.share_token)
  r = await bob.from('invoices').update({ share_token: shared.share_token }).eq('id', bobOwn.id).select()
  record('bob-reuse-token', 'Bob sets his share token to Alice\'s token', none(r), rows(r))
}

// ---- Share link behaviour ----------------------------------------------------
{
  const shared = aInv.find((i) => i.share_token)
  const g = await anon.rpc('get_public_invoice', { p_token: shared.share_token })
  const keys = g.data ? Object.keys(g.data).sort().join(',') : 'null'
  record('share-works', 'Visitor opens a valid share link (expected to work)', true, `fields returned: ${keys}`)
  const leaked = JSON.stringify(g.data ?? {})
  record('share-no-ids', 'Share link response contains no internal ids', !leaked.includes(a.id) && !leaked.includes(shared.id) && !leaked.includes(shared.client_id), `user id / invoice id / client id present: ${leaked.includes(a.id)} / ${leaked.includes(shared.id)} / ${leaked.includes(shared.client_id)}`)
  // Turn the link off and on again on a scratch invoice.
  const scratch = aInv.find((i) => i.status === 'draft')
  const tok = crypto.randomUUID()
  await alice.from('invoices').update({ share_token: tok }).eq('id', scratch.id)
  const on = await anon.rpc('get_public_invoice', { p_token: tok })
  await alice.from('invoices').update({ share_token: null }).eq('id', scratch.id)
  const off = await anon.rpc('get_public_invoice', { p_token: tok })
  record('share-off', 'Old link stops working after "Turn off link"', on.data != null && off.data == null, `while on: ${on.data ? 'visible' : 'hidden'}, after off: ${off.data ? 'visible' : 'hidden'}`)
  record('share-draft', 'A DRAFT invoice can be shared publicly', false, `draft ${scratch.number} was visible while its link was on: ${on.data != null}`)
}

// ---- Nothing of Alice's changed ------------------------------------------------
const after = JSON.stringify((await alice.from('invoices').select('*, invoice_items(*)').order('number')).data)
record('alice-unchanged', 'Alice\'s invoices are byte-for-byte unchanged after all attacks', after === snapshot, after === snapshot ? 'identical' : 'DIFFERENT')
const aCliAfter = (await alice.from('clients').select('*').order('name')).data
record('alice-clients-unchanged', 'Alice\'s clients are unchanged', JSON.stringify(aCliAfter) === JSON.stringify(aCli), `${aCliAfter.length} clients`)
// clean anything Bob managed to create
await bob.from('invoices').delete().in('number', ['XREF-1', 'XREF-2', 'PLANT-1'])

const pad = (s, n) => String(s).padEnd(n)
for (const r of results) console.log(`${pad(r.verdict, 8)} ${pad(r.id, 30)} ${r.what}\n         -> ${r.detail}`)
const allowed = results.filter((r) => r.verdict === 'ALLOWED')
console.log(`\n${results.length} checks, ${results.length - allowed.length} blocked/ok, ${allowed.length} allowed: ${allowed.map((r) => r.id).join(', ') || 'none'}`)
