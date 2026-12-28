// DATA-01: an invoice keeps the currency it was issued in, whatever the account setting becomes.
import { beforeAll, describe, expect, it } from 'vitest'
import { anonClient, makeClient, makeInvoice, newUser } from './helpers.js'

let owner, client

beforeAll(async () => {
  owner = await newUser('currency')
  client = await makeClient(owner.sb)
})

const setCurrency = (currency) => owner.sb.from('profiles').upsert({ user_id: owner.user.id, currency })

describe('invoice currency', () => {
  it('defaults to USD for an account with no settings yet', async () => {
    const invoice = await makeInvoice(owner.sb, client.id)
    expect(invoice.currency).toBe('USD')
  })

  it("is taken from the account's setting when the invoice is created", async () => {
    await setCurrency('EUR')
    const invoice = await makeInvoice(owner.sb, client.id)
    expect(invoice.currency).toBe('EUR')
  })

  it('does not change when the account setting changes later, including on the public link', async () => {
    await setCurrency('EUR')
    const invoice = await makeInvoice(owner.sb, client.id)
    const token = crypto.randomUUID()
    await owner.sb.from('invoices').update({ share_token: token }).eq('id', invoice.id)

    await setCurrency('JPY')

    const { data: after } = await owner.sb.from('invoices').select('currency').eq('id', invoice.id).single()
    expect(after.currency).toBe('EUR')
    const shared = await anonClient().rpc('get_public_invoice', { p_token: token })
    expect(shared.data.currency).toBe('EUR')

    const next = await makeInvoice(owner.sb, client.id)
    expect(next.currency).toBe('JPY')
  })

  it('does not change when the invoice is edited', async () => {
    await setCurrency('GBP')
    const invoice = await makeInvoice(owner.sb, client.id)
    await setCurrency('USD')
    const { error } = await owner.sb.rpc('save_invoice', {
      p_id: invoice.id,
      p_invoice: { client_id: client.id, number: invoice.number, issue_date: '2026-12-01', due_date: '2026-12-31', tax_rate: 5, notes: 'edited' },
      p_items: [{ description: 'Edited', quantity: 1, unit_price: 10 }],
    })
    expect(error).toBeNull()
    const { data: after } = await owner.sb.from('invoices').select('currency, notes').eq('id', invoice.id).single()
    expect(after).toEqual({ currency: 'GBP', notes: 'edited' })
  })

  it('rejects a malformed currency code', async () => {
    const invoice = await makeInvoice(owner.sb, client.id)
    const { error } = await owner.sb.from('invoices').update({ currency: 'dollars' }).eq('id', invoice.id)
    expect(error).toBeTruthy()
  })
})
