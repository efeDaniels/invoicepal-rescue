// Audit probe: what does the database accept when someone skips the app's forms and talks
// to the API directly (which any signed-in user can do with the public key)?
// Uses a throwaway account, "mallory", on LOCAL Supabase only.
//
// Usage: node audit/probe-validation.mjs

import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const env = Object.fromEntries(
  readFileSync(new URL('../.env.local', import.meta.url), 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]),
)
const url = env.VITE_SUPABASE_URL
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)) throw new Error('local only')
const mk = () => createClient(url, env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false } })
const out = []
const log = (id, what, accepted, detail) => out.push(`${accepted ? 'ACCEPTED' : 'REJECTED'} ${id.padEnd(22)} ${what}\n         -> ${detail}`)
const msg = (r) => (r.error ? `${r.error.code ?? r.error.status ?? ''} ${r.error.message}`.trim() : 'ok')

// ---- Sign-up rules -------------------------------------------------------------
const stamp = Date.now()
{
  const r5 = await mk().auth.signUp({ email: `short5-${stamp}@example.com`, password: 'abc12' })
  log('pw-5-chars', 'Sign up with a 5-character password', !r5.error, msg(r5))
  const r6 = await mk().auth.signUp({ email: `short6-${stamp}@example.com`, password: 'abc123' })
  log('pw-6-chars', 'Sign up with a 6-character password (the form demands 8)', !r6.error, msg(r6))
  const rc = await mk().auth.signUp({ email: `common-${stamp}@example.com`, password: 'password' })
  log('pw-common', 'Sign up with the password "password"', !rc.error, msg(rc))
  const dup = await mk().auth.signUp({ email: 'alice@example.com', password: 'whatever-123' })
  log('signup-existing', 'Sign up with an email that already has an account', !dup.error, `${msg(dup)} (a distinct message tells an outsider the address is registered)`)
}

const m = mk()
const email = `mallory-${stamp}@example.com`
const su = await m.auth.signUp({ email, password: 'local-demo-mallory-1' })
if (su.error) throw su.error
const client = (await m.from('clients').insert({ name: 'Probe Client' }).select().single()).data
const base = { client_id: client.id, issue_date: '2026-12-01', due_date: '2026-12-31' }
let n = 0
const inv = (extra) => ({ ...base, number: `P-${++n}`, ...extra })

// ---- Field rules ---------------------------------------------------------------
{
  let r = await m.from('invoices').insert(inv({ status: 'banana' })).select()
  log('status-invalid', 'Invoice with a made-up status', !r.error, msg(r))
  r = await m.from('invoices').insert(inv({ tax_rate: 101 })).select()
  log('tax-over-100', 'Tax rate of 101%', !r.error, msg(r))
  r = await m.from('invoices').insert(inv({ tax_rate: -5 })).select()
  log('tax-negative', 'Negative tax rate', !r.error, msg(r))
  r = await m.from('invoices').insert(inv({ issue_date: '2026-12-31', due_date: '2026-01-01' })).select()
  log('due-before-issue', 'Due date before the issue date (the form blocks this)', !r.error, msg(r))
  r = await m.from('invoices').insert(inv({ status: 'paid', paid_at: null })).select()
  log('paid-no-date', 'Status "paid" with no payment date', !r.error, msg(r))
  r = await m.from('invoices').insert(inv({ status: 'draft', paid_at: '2031-01-01T00:00:00Z' })).select()
  log('draft-with-paid-date', 'A draft that carries a payment date in 2031', !r.error, msg(r))
  r = await m.from('invoices').insert(inv({ number: 'X'.repeat(10000) })).select('id')
  log('number-10k', 'Invoice number 10,000 characters long', !r.error, msg(r))
  r = await m.from('invoices').insert(inv({ notes: 'N'.repeat(1024 * 1024) })).select('id')
  log('notes-1mb', 'Notes field holding 1 MB of text', !r.error, msg(r))
  r = await m.from('invoices').insert(inv({ notes: 'N'.repeat(8 * 1024 * 1024) })).select('id')
  log('notes-8mb', 'Notes field holding 8 MB of text', !r.error, msg(r))
  r = await m.from('clients').insert({ name: 'Bad Email', email: 'not an email' }).select()
  log('client-bad-email', 'Client with an invalid email address', !r.error, msg(r))
  r = await m.from('clients').insert({ name: '   ' }).select()
  log('client-blank-name', 'Client whose name is only spaces', !r.error, msg(r))

  const good = (await m.from('invoices').insert(inv({})).select().single()).data
  r = await m.from('invoice_items').insert({ invoice_id: good.id, description: 'neg', quantity: -1, unit_price: 10 }).select()
  log('qty-negative', 'Negative quantity', !r.error, msg(r))
  r = await m.from('invoice_items').insert({ invoice_id: good.id, description: 'neg', quantity: 1, unit_price: -10 }).select()
  log('price-negative', 'Negative price (so no credit / discount lines either)', !r.error, msg(r))
  r = await m.from('invoice_items').insert({ invoice_id: good.id, description: '', quantity: 1, unit_price: 10 }).select()
  log('item-blank', 'Line item with an empty description', !r.error, msg(r))
  r = await m.from('invoice_items').insert({ invoice_id: good.id, description: 'huge', quantity: 9999999999.99, unit_price: 9999999999.99 }).select()
  log('item-huge', 'Line item of 9,999,999,999.99 x 9,999,999,999.99', !r.error, msg(r))
  r = await m.from('invoice_items').insert({ invoice_id: good.id, description: 'precise', quantity: 1.005, unit_price: 19.999 }).select().single()
  log('item-rounding', 'Quantity 1.005 and price 19.999 sent to the API', !r.error, r.data ? `stored as quantity ${r.data.quantity}, price ${r.data.unit_price}` : msg(r))
  r = await m.rpc('save_invoice', { p_id: null, p_invoice: { ...inv({}) }, p_items: Array.from({ length: 5000 }, (_, i) => ({ description: `row ${i}`, quantity: 1, unit_price: 1 })) })
  log('items-5000', 'One invoice with 5,000 line items', !r.error, msg(r))
  r = await m.rpc('save_invoice', { p_id: null, p_invoice: { ...inv({}) }, p_items: [] })
  log('items-none', 'Invoice saved with no line items at all (the form blocks this)', !r.error, msg(r))
  r = await m.from('profiles').upsert({ user_id: su.data.user.id, currency: 'ZZZ' }).select()
  log('currency-fake', 'Profile currency set to "ZZZ"', !r.error, msg(r))
}

// ---- Row cap: does the app still see everything past 1,000 invoices? -------------
{
  const bulk = Array.from({ length: 1005 }, (_, i) => ({ ...base, number: `BULK-${String(i).padStart(5, '0')}`, status: 'paid', paid_at: '2026-12-15T12:00:00Z' }))
  const ins = await m.from('invoices').insert(bulk).select('id')
  const ids = (ins.data ?? []).map((r) => r.id)
  for (let i = 0; i < ids.length; i += 500) {
    await m.from('invoice_items').insert(ids.slice(i, i + 500).map((id) => ({ invoice_id: id, description: 'Work', quantity: 1, unit_price: 100 })))
  }
  const total = await m.from('invoices').select('id', { count: 'exact', head: true })
  // Same query the dashboard and the invoice list use (src/lib/api.js:6).
  const list = await m.from('invoices').select('*, clients(name, company), invoice_items(quantity, unit_price)').order('created_at', { ascending: false })
  log('row-cap', 'Account with more invoices than the API returns in one request', true, `account has ${total.count} invoices; the dashboard query received ${list.data?.length}`)
  const bulkSeen = (list.data ?? []).filter((i) => i.number.startsWith('BULK-')).length
  log('row-cap-money', 'Effect on "Total paid" for the 1,005 x 100.00 paid invoices', true, `true total 100500.00; dashboard would add up ${bulkSeen} of them = ${(bulkSeen * 100).toFixed(2)}`)
}

// ---- Brute force / flooding ------------------------------------------------------
{
  const t0 = Date.now()
  let wrong = 0, limited = 0
  for (let i = 0; i < 60; i++) {
    const r = await mk().auth.signInWithPassword({ email: 'alice@example.com', password: `guess-${i}` })
    if (r.error?.status === 429) limited++
    else if (r.error) wrong++
  }
  log('login-bruteforce', '60 wrong-password attempts on one account, back to back', limited === 0, `${wrong} answered "invalid credentials", ${limited} rate-limited, in ${((Date.now() - t0) / 1000).toFixed(1)}s`)
  const ok = await mk().auth.signInWithPassword({ email: 'alice@example.com', password: 'local-demo-alice-1' })
  log('login-after-guesses', 'Correct password still works right after the 60 failures (no lockout)', !ok.error, msg(ok))

  let made = 0, lim = 0
  for (let i = 0; i < 40; i++) {
    const r = await mk().auth.signUp({ email: `flood-${stamp}-${i}@example.com`, password: 'local-demo-flood-1' })
    if (r.error?.status === 429) lim++
    else if (!r.error) made++
  }
  log('signup-flood', '40 sign-ups in a row from one machine', lim === 0, `${made} accounts created, ${lim} rate-limited`)

  const tok = crypto.randomUUID()
  let served = 0
  const t1 = Date.now()
  await Promise.all(Array.from({ length: 300 }, async () => { const r = await mk().rpc('get_public_invoice', { p_token: tok }); if (!r.error) served++ }))
  log('share-guessing', '300 share-link guesses in parallel with no account', served === 300, `${served}/300 answered in ${((Date.now() - t1) / 1000).toFixed(1)}s (token space is 2^122, so guessing is not practical)`)
}

console.log(out.join('\n'))
console.log(`\nthrowaway account: ${email}`)
