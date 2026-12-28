// DATA-03: a paid invoice cannot be changed or deleted until it is marked unpaid again.
import { beforeAll, describe, expect, it } from 'vitest'
import { makeClient, makeInvoice, newUser } from './helpers.js'

let owner, client
const LOCKED = 'Mark it as unpaid first'
const markPaid = (id) => owner.sb.from('invoices').update({ status: 'paid', paid_at: new Date().toISOString() }).eq('id', id)
const edit = (invoice, changes = {}) =>
  owner.sb.rpc('save_invoice', {
    p_id: invoice.id,
    p_invoice: { client_id: client.id, number: invoice.number, issue_date: invoice.issue_date, due_date: invoice.due_date, tax_rate: 0, notes: 'edited', ...changes },
    p_items: [{ description: 'Changed', quantity: 1, unit_price: 1 }],
  })

beforeAll(async () => {
  owner = await newUser('rules')
  client = await makeClient(owner.sb)
})

describe('a paid invoice', () => {
  it('cannot be edited, through the editor or directly', async () => {
    const invoice = await makeInvoice(owner.sb, client.id)
    expect((await markPaid(invoice.id)).error).toBeNull()

    expect((await edit(invoice)).error?.message).toContain(LOCKED)
    expect((await owner.sb.from('invoices').update({ notes: 'sneaky' }).eq('id', invoice.id)).error?.message).toContain(LOCKED)
    expect((await owner.sb.from('invoices').update({ tax_rate: 50 }).eq('id', invoice.id)).error?.message).toContain(LOCKED)
    const item = invoice.invoice_items[0]
    expect((await owner.sb.from('invoice_items').update({ unit_price: 1 }).eq('id', item.id)).error?.message).toContain(LOCKED)
    expect((await owner.sb.from('invoice_items').delete().eq('id', item.id)).error?.message).toContain(LOCKED)
    expect((await owner.sb.from('invoice_items').insert({ invoice_id: invoice.id, description: 'extra', quantity: 1, unit_price: 1 })).error?.message).toContain(LOCKED)

    const { data: after } = await owner.sb.from('invoices').select('notes, tax_rate, invoice_items(description, unit_price)').eq('id', invoice.id).single()
    expect(after).toEqual({ notes: 'test', tax_rate: 0, invoice_items: [{ description: 'Work', unit_price: 50 }] })
  })

  it('cannot be deleted', async () => {
    const invoice = await makeInvoice(owner.sb, client.id)
    await markPaid(invoice.id)
    expect((await owner.sb.from('invoices').delete().eq('id', invoice.id)).error?.message).toContain(LOCKED)
    expect((await owner.sb.from('invoices').select('id').eq('id', invoice.id)).data).toHaveLength(1)
  })

  it('can still have its share link turned on and off', async () => {
    const invoice = await makeInvoice(owner.sb, client.id)
    await markPaid(invoice.id)
    expect((await owner.sb.from('invoices').update({ share_token: crypto.randomUUID() }).eq('id', invoice.id)).error).toBeNull()
    expect((await owner.sb.from('invoices').update({ share_token: null }).eq('id', invoice.id)).error).toBeNull()
  })

  it('can be marked unpaid, and then edited and deleted again', async () => {
    const invoice = await makeInvoice(owner.sb, client.id)
    await markPaid(invoice.id)
    expect((await owner.sb.from('invoices').update({ status: 'sent', paid_at: null }).eq('id', invoice.id)).error).toBeNull()
    expect((await edit(invoice)).error).toBeNull()
    expect((await owner.sb.from('invoices').delete().eq('id', invoice.id)).error).toBeNull()
  })
})

describe('an unpaid invoice', () => {
  it('can be edited, and records when it last changed', async () => {
    const invoice = await makeInvoice(owner.sb, client.id)
    expect(invoice.updated_at).toBeTruthy()
    await new Promise((r) => setTimeout(r, 20))
    expect((await edit(invoice)).error).toBeNull()
    const { data: after } = await owner.sb.from('invoices').select('updated_at, notes').eq('id', invoice.id).single()
    expect(after.notes).toBe('edited')
    expect(new Date(after.updated_at).getTime()).toBeGreaterThan(new Date(invoice.updated_at).getTime())
  })
})
