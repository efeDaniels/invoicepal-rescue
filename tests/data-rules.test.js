// DATA-05 and SEC-07: the database refuses states the forms would never produce.
import { beforeAll, describe, expect, it } from 'vitest'
import { makeClient, makeInvoice, newUser } from './helpers.js'

let owner, client
beforeAll(async () => {
  owner = await newUser('data')
  client = await makeClient(owner.sb)
})
const base = () => ({ client_id: client.id, number: `D-${Date.now()}-${Math.random()}`.slice(0, 40), issue_date: '2026-12-01', due_date: '2026-12-31' })

describe('database rules', () => {
  it('rejects a due date before the issue date', async () => {
    expect((await owner.sb.from('invoices').insert({ ...base(), issue_date: '2026-12-31', due_date: '2026-01-01' })).error).toBeTruthy()
  })
  it('rejects "paid" without a payment date, and a payment date on anything else', async () => {
    expect((await owner.sb.from('invoices').insert({ ...base(), status: 'paid', paid_at: null })).error).toBeTruthy()
    expect((await owner.sb.from('invoices').insert({ ...base(), status: 'draft', paid_at: '2031-01-01T00:00:00Z' })).error).toBeTruthy()
    expect((await owner.sb.from('invoices').insert({ ...base(), status: 'paid', paid_at: '2026-12-20T00:00:00Z' })).error).toBeNull()
  })
  it('rejects a blank line item and an invoice saved with no items', async () => {
    const invoice = await makeInvoice(owner.sb, client.id)
    expect((await owner.sb.from('invoice_items').insert({ invoice_id: invoice.id, description: '   ', quantity: 1, unit_price: 1 })).error).toBeTruthy()
    const empty = await owner.sb.rpc('save_invoice', { p_id: null, p_invoice: base(), p_items: [] })
    expect(empty.error?.message).toContain('at least one line item')
  })
  it('rejects malformed email addresses and unknown currencies', async () => {
    expect((await owner.sb.from('clients').insert({ name: 'Bad Email', email: 'not an email' })).error).toBeTruthy()
    expect((await owner.sb.from('clients').insert({ name: 'Good Email', email: 'ok@example.com' })).error).toBeNull()
    expect((await owner.sb.from('profiles').upsert({ user_id: owner.user.id, currency: 'ZZZ' })).error).toBeTruthy()
    expect((await owner.sb.from('profiles').upsert({ user_id: owner.user.id, email: 'nope' })).error).toBeTruthy()
    expect((await owner.sb.from('profiles').upsert({ user_id: owner.user.id, currency: 'GBP', email: 'me@example.com' })).error).toBeNull()
  })
})
