// Fake seed data for LOCAL development only.
// Creates two demo accounts, each with their own clients and invoices, by going
// through the same public API the app uses (sign-up, table inserts, save_invoice).
// Every name, address and amount here is invented.
//
// Usage: node scripts/seed.mjs        (reads VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY from .env.local)

import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const env = Object.fromEntries(
  readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split('\n')
    .filter((l) => l.includes('=') && !l.startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]),
)

const url = env.VITE_SUPABASE_URL
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)) {
  console.error(`Refusing to seed: ${url} is not a local Supabase.`)
  process.exit(1)
}

// Local-only test accounts. Never reuse these anywhere real.
export const ACCOUNTS = [
  {
    email: 'alice@example.com',
    password: 'local-demo-alice-1',
    profile: { business_name: 'Alice Moreau Design', email: 'alice@example.com', address: '12 Rue des Lilas\n69003 Lyon', currency: 'EUR' },
    clients: [
      { name: 'Jonas Weber', company: 'Northwind Bakery', email: 'jonas@northwind.example', address: '4 Mill Lane\nBristol BS1 4DJ' },
      { name: 'Priya Nair', company: 'Kestrel Robotics', email: 'priya@kestrel.example', address: '88 Harbour Road\nDublin 2' },
      { name: 'Tom Okafor', company: null, email: 'tom@okafor.example', address: null },
    ],
    invoices: [
      { client: 0, number: 'INV-0001', issue: -75, due: -45, tax: 20, status: 'paid', paidAgo: 50,
        items: [['Brand identity package', 1, 2400], ['Logo animation', 1, 650]] },
      { client: 1, number: 'INV-0002', issue: -40, due: -10, tax: 20, status: 'sent',
        items: [['UX audit (hours)', 14.5, 95], ['Workshop facilitation', 1, 800]] },
      { client: 0, number: 'INV-0003', issue: -12, due: 18, tax: 20, status: 'sent', share: true,
        items: [['Packaging design', 3, 333.33], ['Print-ready artwork', 1, 149.99]] },
      { client: 2, number: 'INV-0004', issue: -2, due: 28, tax: 0, status: 'draft',
        items: [['Portfolio website', 1, 1800]] },
      { client: 1, number: 'INV-0005', issue: -20, due: 10, tax: 8.25, status: 'paid', paidAgo: 5,
        items: [['Icon set', 24, 19.99], ['Rush fee', 1, 0.1], ['Licence', 3, 0.2]] },
    ],
  },
  {
    email: 'bob@example.com',
    password: 'local-demo-bob-1',
    profile: { business_name: 'Bob Castillo Consulting', email: 'bob@example.com', address: '500 Market Street\nAustin, TX 78701', currency: 'USD' },
    clients: [
      { name: 'Hana Suzuki', company: 'Lumen Health', email: 'hana@lumen.example', address: '9 Cedar Court\nPortland, OR 97201' },
      { name: 'Marcus Lindqvist', company: 'Fjord Freight', email: 'marcus@fjord.example', address: null },
    ],
    invoices: [
      { client: 0, number: 'INV-0001', issue: -30, due: 0, tax: 0, status: 'sent', share: true,
        items: [['Data migration (confidential rate)', 40, 185]] },
      { client: 1, number: 'INV-0002', issue: -60, due: -30, tax: 0, status: 'paid', paidAgo: 33,
        items: [['Monthly retainer', 1, 5000]] },
    ],
  },
]

const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10)
const must = ({ data, error }, what) => {
  if (error) throw new Error(`${what}: ${error.message}`)
  return data
}

for (const acct of ACCOUNTS) {
  const sb = createClient(url, env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false } })

  let { data, error } = await sb.auth.signInWithPassword({ email: acct.email, password: acct.password })
  if (error) ({ data, error } = await sb.auth.signUp({ email: acct.email, password: acct.password }))
  if (error) throw new Error(`auth ${acct.email}: ${error.message}`)
  const userId = data.user.id

  const existing = must(await sb.from('invoices').select('id').limit(1), 'check existing')
  if (existing.length) {
    console.log(`${acct.email}: already seeded, skipping`)
    continue
  }

  must(await sb.from('profiles').upsert({ user_id: userId, ...acct.profile }), 'profile')
  const clients = must(await sb.from('clients').insert(acct.clients).select('id'), 'clients')

  for (const inv of acct.invoices) {
    const id = must(
      await sb.rpc('save_invoice', {
        p_id: null,
        p_invoice: {
          client_id: clients[inv.client].id,
          number: inv.number,
          issue_date: day(inv.issue),
          due_date: day(inv.due),
          tax_rate: inv.tax,
          notes: 'Thank you for your business.',
        },
        p_items: inv.items.map(([description, quantity, unit_price]) => ({ description, quantity, unit_price })),
      }),
      `invoice ${inv.number}`,
    )
    const patch = { status: inv.status }
    if (inv.status === 'paid') patch.paid_at = new Date(Date.now() - inv.paidAgo * 86400000).toISOString()
    if (inv.share) patch.share_token = crypto.randomUUID()
    must(await sb.from('invoices').update(patch).eq('id', id), `status ${inv.number}`)
  }
  console.log(`${acct.email}: ${acct.clients.length} clients, ${acct.invoices.length} invoices`)
}
