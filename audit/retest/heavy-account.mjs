// Re-test helper for REL-03. The original validation probe created 1,005 paid invoices and
// then added a 100.00 line to each. The fixed app refuses to change a paid invoice (DATA-03),
// so those lines were rejected and the invoices were left empty. This does the same thing in
// the order the app allows: mark unpaid, add the line, mark paid again.
// Usage: node audit/retest/heavy-account.mjs <throwaway account email>
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const env = Object.fromEntries(readFileSync(new URL('../../.env.local', import.meta.url), 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]))
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(env.VITE_SUPABASE_URL)) throw new Error('local only')
const m = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false } })
const login = await m.auth.signInWithPassword({ email: process.argv[2], password: 'local-demo-mallory-1' })
if (login.error) throw login.error

const blocked = await m.from('invoice_items').insert({ invoice_id: (await m.from('invoices').select('id').like('number', 'BULK-%').limit(1)).data[0].id, description: 'Work', quantity: 1, unit_price: 100 })
console.log(`adding a line to a paid invoice: ${blocked.error ? `refused (${blocked.error.message})` : 'accepted'}`)

const fail = (step, r) => { if (r.error) throw new Error(`${step}: ${r.error.message}`) }
fail('unpay', await m.from('invoices').update({ status: 'sent', paid_at: null }).like('number', 'BULK-%'))
const ids = []
for (let from = 0; ; from += 1000) {
  const page = await m.from('invoices').select('id').like('number', 'BULK-%').order('id').range(from, from + 999)
  fail('list', page); ids.push(...page.data.map((r) => r.id)); if (page.data.length < 1000) break
}
for (let i = 0; i < ids.length; i += 500) fail('items', await m.from('invoice_items').insert(ids.slice(i, i + 500).map((id) => ({ invoice_id: id, description: 'Work', quantity: 1, unit_price: 100 }))))
fail('pay', await m.from('invoices').update({ status: 'paid', paid_at: '2026-12-15T12:00:00Z' }).like('number', 'BULK-%'))

const stats = await m.rpc('dashboard_stats', { p_today: '2026-12-28', p_tz: 'UTC' }); fail('stats', stats)
const old = await m.from('invoices').select('*, invoice_items(quantity, unit_price)').order('created_at', { ascending: false })
const oldSum = old.data.filter((i) => i.status === 'paid').reduce((s, i) => s + i.invoice_items.reduce((t, it) => t + it.quantity * it.unit_price, 0), 0)
console.log(`bulk invoices given a 100.00 line: ${ids.length}`)
console.log(`old method (download everything, add up in the browser): received ${old.data.length} rows, total paid ${oldSum.toFixed(2)}`)
console.log(`new method (dashboard_stats): paid_count ${stats.data.paid_count}, paid_total ${Number(stats.data.paid_total).toFixed(2)}`)
