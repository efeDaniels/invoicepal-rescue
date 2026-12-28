// Data access between accounts. "Alice" owns the data; "Bob" is another signed-in customer;
// a "visitor" has no account. Every test here must keep passing for the app to be safe to run.
import { beforeAll, describe, expect, it } from 'vitest'
import { anonClient, blocked, makeClient, makeInvoice, newUser } from './helpers.js'

let alice, bob, visitor
let aClient, aInvoice, aItem, bClient, bInvoice
let snapshot

// updated_at is left out: Alice turns her own share link on and off during these tests.
const aliceData = async () =>
  JSON.stringify({
    invoices: (await alice.sb.from('invoices').select('*, invoice_items(*)').order('number')).data.map(({ updated_at: _changes, ...rest }) => rest),
    clients: (await alice.sb.from('clients').select('*').order('name')).data,
    profile: (await alice.sb.from('profiles').select('*')).data,
  })

beforeAll(async () => {
  ;[alice, bob] = await Promise.all([newUser('alice'), newUser('bob')])
  visitor = anonClient()
  await alice.sb.from('profiles').upsert({ user_id: alice.user.id, business_name: 'Alice Ltd', currency: 'EUR' })
  aClient = await makeClient(alice.sb, { name: 'Alice Client' })
  aInvoice = await makeInvoice(alice.sb, aClient.id)
  aItem = aInvoice.invoice_items[0]
  bClient = await makeClient(bob.sb, { name: 'Bob Client' })
  bInvoice = await makeInvoice(bob.sb, bClient.id)
  snapshot = await aliceData()
})

describe('a visitor with no account', () => {
  it.each(['profiles', 'clients', 'invoices', 'invoice_items'])('cannot read table %s', async (table) => {
    expect(blocked(await visitor.from(table).select('*'))).toBe(true)
  })

  it('cannot write into an account', async () => {
    expect(blocked(await visitor.from('clients').insert({ name: 'planted', user_id: alice.user.id }).select())).toBe(true)
  })

  it('cannot call save_invoice', async () => {
    const res = await visitor.rpc('save_invoice', { p_id: aInvoice.id, p_invoice: { client_id: aClient.id, number: 'HACK', issue_date: '2026-01-01', due_date: '2026-01-02' }, p_items: [] })
    expect(res.error).toBeTruthy()
  })

  it('gets nothing from the share function for an unknown or empty token', async () => {
    expect((await visitor.rpc('get_public_invoice', { p_token: crypto.randomUUID() })).data).toBeNull()
    expect((await visitor.rpc('get_public_invoice', { p_token: null })).data).toBeNull()
  })
})

describe('another signed-in customer', () => {
  it('sees only their own rows when listing', async () => {
    const { data } = await bob.sb.from('invoices').select('user_id')
    expect(data.length).toBeGreaterThan(0)
    expect(data.every((row) => row.user_id === bob.user.id)).toBe(true)
  })

  it("cannot read Alice's invoice, items, client or profile", async () => {
    expect(blocked(await bob.sb.from('invoices').select('*').eq('id', aInvoice.id))).toBe(true)
    expect(blocked(await bob.sb.from('invoice_items').select('*').eq('invoice_id', aInvoice.id))).toBe(true)
    expect(blocked(await bob.sb.from('clients').select('*').eq('id', aClient.id))).toBe(true)
    expect(blocked(await bob.sb.from('profiles').select('*').eq('user_id', alice.user.id))).toBe(true)
    expect(blocked(await bob.sb.from('invoices').select('id, clients(*), invoice_items(*)').eq('id', aInvoice.id))).toBe(true)
  })

  it("cannot change or delete Alice's rows", async () => {
    expect(blocked(await bob.sb.from('invoices').update({ notes: 'changed by bob' }).eq('id', aInvoice.id).select())).toBe(true)
    expect(blocked(await bob.sb.from('invoices').delete().eq('id', aInvoice.id).select())).toBe(true)
    expect(blocked(await bob.sb.from('invoice_items').update({ unit_price: 0.01 }).eq('id', aItem.id).select())).toBe(true)
    expect(blocked(await bob.sb.from('invoice_items').delete().eq('invoice_id', aInvoice.id).select())).toBe(true)
    expect(blocked(await bob.sb.from('clients').update({ email: 'bob@evil.example' }).eq('id', aClient.id).select())).toBe(true)
    expect(blocked(await bob.sb.from('clients').delete().eq('id', aClient.id).select())).toBe(true)
    expect(blocked(await bob.sb.from('profiles').update({ business_name: 'Owned by Bob' }).eq('user_id', alice.user.id).select())).toBe(true)
    expect(blocked(await bob.sb.from('profiles').upsert({ user_id: alice.user.id, business_name: 'Owned by Bob' }).select())).toBe(true)
  })

  it("cannot plant rows in Alice's account", async () => {
    expect(blocked(await bob.sb.from('clients').insert({ name: 'planted', user_id: alice.user.id }).select())).toBe(true)
    expect(blocked(await bob.sb.from('invoices').insert({ user_id: alice.user.id, client_id: aClient.id, number: 'PLANT-1', due_date: '2027-01-01' }).select())).toBe(true)
    expect(blocked(await bob.sb.from('invoice_items').insert({ invoice_id: aInvoice.id, description: 'injected', quantity: 1, unit_price: 9999 }).select())).toBe(true)
  })

  it("cannot link his own rows to Alice's", async () => {
    expect(blocked(await bob.sb.from('invoices').insert({ client_id: aClient.id, number: 'XREF-1', due_date: '2027-01-01' }).select())).toBe(true)
    expect(blocked(await bob.sb.from('invoices').update({ client_id: aClient.id }).eq('id', bInvoice.id).select())).toBe(true)
    expect(blocked(await bob.sb.from('invoices').update({ user_id: alice.user.id }).eq('id', bInvoice.id).select())).toBe(true)
    expect(blocked(await bob.sb.from('invoice_items').update({ invoice_id: aInvoice.id }).eq('id', bInvoice.invoice_items[0].id).select())).toBe(true)
  })

  it('cannot reach Alice through save_invoice', async () => {
    const overwrite = await bob.sb.rpc('save_invoice', { p_id: aInvoice.id, p_invoice: { client_id: aClient.id, number: 'HACK', issue_date: '2026-01-01', due_date: '2026-01-02' }, p_items: [{ description: 'x', quantity: 1, unit_price: 1 }] })
    expect(overwrite.error).toBeTruthy()
    const xref = await bob.sb.rpc('save_invoice', { p_id: null, p_invoice: { client_id: aClient.id, number: 'XREF-2', issue_date: '2026-01-01', due_date: '2026-01-02' }, p_items: [{ description: 'x', quantity: 1, unit_price: 1 }] })
    expect(xref.error).toBeTruthy()
  })

  it("cannot take over Alice's share link", async () => {
    const token = crypto.randomUUID()
    await alice.sb.from('invoices').update({ share_token: token }).eq('id', aInvoice.id)
    expect(blocked(await bob.sb.from('invoices').update({ share_token: token }).eq('id', bInvoice.id).select())).toBe(true)
    await alice.sb.from('invoices').update({ share_token: null }).eq('id', aInvoice.id)
  })
})

describe('the public share link', () => {
  it('shows the invoice to a visitor, without internal ids, and stops when turned off', async () => {
    const token = crypto.randomUUID()
    await alice.sb.from('invoices').update({ share_token: token }).eq('id', aInvoice.id)

    const on = await visitor.rpc('get_public_invoice', { p_token: token })
    expect(on.data.number).toBe(aInvoice.number)
    expect(on.data.items).toHaveLength(1)
    const body = JSON.stringify(on.data)
    for (const secret of [alice.user.id, aInvoice.id, aClient.id, aItem.id]) expect(body).not.toContain(secret)

    await alice.sb.from('invoices').update({ share_token: null }).eq('id', aInvoice.id)
    expect((await visitor.rpc('get_public_invoice', { p_token: token })).data).toBeNull()
  })
})

describe('after every attack above', () => {
  it("Alice's data is exactly as it was", async () => {
    expect(await aliceData()).toBe(snapshot)
  })
})
