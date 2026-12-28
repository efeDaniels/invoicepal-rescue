// Shared helpers for the integration tests. They talk to a LOCAL Supabase through the same
// public API and public key the app uses, so they prove what a real user could or could not do.
import { existsSync, readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'

function loadEnv() {
  const env = { ...process.env }
  const file = new URL('../.env.local', import.meta.url)
  if (existsSync(file)) {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (!line.includes('=') || line.startsWith('#')) continue
      const key = line.slice(0, line.indexOf('='))
      if (!env[key]) env[key] = line.slice(line.indexOf('=') + 1).trim()
    }
  }
  return env
}

const env = loadEnv()
export const SUPABASE_URL = env.VITE_SUPABASE_URL
export const ANON_KEY = env.VITE_SUPABASE_ANON_KEY
export const MAILPIT_URL = env.MAILPIT_URL || 'http://127.0.0.1:54324'

if (!SUPABASE_URL || !ANON_KEY) throw new Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (see README: running the tests).')
// These tests create accounts and try to break things. Never point them at a real project.
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(SUPABASE_URL)) throw new Error(`Refusing to run tests against ${SUPABASE_URL}: local Supabase only.`)

export const anonClient = () => createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } })

let counter = 0
export const TEST_PASSWORD = 'Test-password-1'

// A brand-new signed-in account with a unique address.
export async function newUser(label = 'user') {
  const sb = anonClient()
  const email = `${label}-${Date.now()}-${++counter}-${Math.random().toString(36).slice(2, 8)}@example.com`
  const { data, error } = await sb.auth.signUp({ email, password: TEST_PASSWORD })
  if (error) throw new Error(`sign-up failed: ${error.message}`)
  if (!data.session) throw new Error('sign-up returned no session: email confirmation must be off for local tests')
  return { sb, user: data.user, email, password: TEST_PASSWORD }
}

export async function makeClient(sb, values = {}) {
  const { data, error } = await sb.from('clients').insert({ name: 'Test Client', company: 'Test Co', email: 'client@example.com', ...values }).select().single()
  if (error) throw new Error(`client insert failed: ${error.message}`)
  return data
}

let invoiceNo = 0
export async function makeInvoice(sb, clientId, { items, ...invoice } = {}) {
  const { data: id, error } = await sb.rpc('save_invoice', {
    p_id: null,
    p_invoice: { client_id: clientId, number: `T-${Date.now()}-${++invoiceNo}`, issue_date: '2026-12-01', due_date: '2026-12-31', tax_rate: 0, notes: 'test', ...invoice },
    p_items: items ?? [{ description: 'Work', quantity: 2, unit_price: 50 }],
  })
  if (error) throw new Error(`save_invoice failed: ${error.message}`)
  const { data } = await sb.from('invoices').select('*, invoice_items(*)').eq('id', id).single()
  return data
}

// True when a request returned nothing usable: an error, or zero rows.
export const blocked = (res) => Boolean(res.error) || (res.data ?? []).length === 0
