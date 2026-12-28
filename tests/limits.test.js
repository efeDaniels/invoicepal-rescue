// SEC-03: one account cannot store unlimited data in a single row or invoice.
import { beforeAll, describe, expect, it } from 'vitest'
import { makeClient, makeInvoice, newUser } from './helpers.js'

let owner, client
const item = (i) => ({ description: `row ${i}`, quantity: 1, unit_price: 1 })
const save = (items, extra = {}) =>
  owner.sb.rpc('save_invoice', { p_id: null, p_invoice: { client_id: client.id, number: `L-${Date.now()}-${Math.random()}`.slice(0, 40), issue_date: '2026-12-01', due_date: '2026-12-31', ...extra }, p_items: items })

beforeAll(async () => {
  owner = await newUser('limits')
  client = await makeClient(owner.sb)
})

describe('size limits', () => {
  it('rejects over-long text in every free-text field', async () => {
    expect((await save([item(1)], { notes: 'N'.repeat(5001) })).error).toBeTruthy()
    expect((await save([item(1)], { number: 'X'.repeat(51) })).error).toBeTruthy()
    expect((await save([{ description: 'D'.repeat(1001), quantity: 1, unit_price: 1 }])).error).toBeTruthy()
    expect((await owner.sb.from('clients').insert({ name: 'N'.repeat(201) })).error).toBeTruthy()
    expect((await owner.sb.from('clients').insert({ name: 'ok', address: 'A'.repeat(1001) })).error).toBeTruthy()
    expect((await owner.sb.from('profiles').upsert({ user_id: owner.user.id, business_name: 'B'.repeat(201) })).error).toBeTruthy()
  })

  it('accepts text at the limit', async () => {
    expect((await save([{ description: 'D'.repeat(1000), quantity: 1, unit_price: 1 }], { notes: 'N'.repeat(5000), number: 'X'.repeat(50) })).error).toBeNull()
  })

  it('allows 200 line items and rejects 201', async () => {
    expect((await save(Array.from({ length: 200 }, (_, i) => item(i)))).error).toBeNull()
    const tooMany = await save(Array.from({ length: 201 }, (_, i) => item(i)))
    expect(tooMany.error?.message).toContain('at most 200 line items')
  })

  it('applies the item limit to direct inserts too', async () => {
    const invoice = await makeInvoice(owner.sb, client.id, { items: Array.from({ length: 200 }, (_, i) => item(i)) })
    const extra = await owner.sb.from('invoice_items').insert({ invoice_id: invoice.id, ...item(201) })
    expect(extra.error?.message).toContain('at most 200 line items')
  })
})
