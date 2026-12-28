// Re-test helper: runs the original access probe unchanged, and compares Alice's invoices
// before and after it, field by field. The original probe compares byte for byte, and the
// fixed app adds an "updated_at" time that moves when Alice switches her own share link
// on and off (which the probe does), so this shows exactly which fields differ.
// Usage: node audit/retest/access-with-snapshot.mjs
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

const env = Object.fromEntries(readFileSync(new URL('../../.env.local', import.meta.url), 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]))
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(env.VITE_SUPABASE_URL)) throw new Error('local only')
const alice = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false } })
await alice.auth.signInWithPassword({ email: 'alice@example.com', password: 'local-demo-alice-1' })
const read = async () => (await alice.from('invoices').select('*, invoice_items(*)').order('number')).data

const before = await read()
const out = execFileSync('node', [new URL('../probe-access.mjs', import.meta.url).pathname], { encoding: 'utf8' })
const after = await read()

const changed = new Set()
before.forEach((inv, i) => { for (const key of Object.keys(inv)) if (JSON.stringify(inv[key]) !== JSON.stringify(after[i]?.[key])) changed.add(key) })
console.log(out.trim().split('\n').slice(-1)[0])
console.log(`Alice's invoices: ${before.length} before, ${after.length} after`)
console.log(`Fields that differ after the probe: ${[...changed].join(', ') || 'none'}`)
