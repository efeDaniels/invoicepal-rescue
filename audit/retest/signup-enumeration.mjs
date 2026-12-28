// Re-test helper for SEC-05: does sign-up answer differently for an address that already has
// an account? Run once with email confirmation off (the local default) and once with it on.
// Usage: node audit/retest/signup-enumeration.mjs
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
const env = Object.fromEntries(readFileSync(new URL('../../.env.local', import.meta.url), 'utf8').split('\n').filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]))
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(env.VITE_SUPABASE_URL)) throw new Error('local only')
const mk = () => createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false } })
const shape = (r) => (r.error ? `error: ${r.error.code} ${r.error.message}` : `ok, session: ${r.data.session ? 'yes' : 'no'}, user returned: ${r.data.user ? 'yes' : 'no'}`)
const existing = shape(await mk().auth.signUp({ email: 'alice@example.com', password: 'Whatever-12345' }))
const fresh = shape(await mk().auth.signUp({ email: `fresh-${Date.now()}@example.com`, password: 'Whatever-12345' }))
console.log(`existing address: ${existing}`)
console.log(`new address:      ${fresh}`)
console.log(existing === fresh ? 'SAME answer: an outsider cannot tell' : 'DIFFERENT answers: an outsider can tell')
