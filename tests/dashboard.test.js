// REL-03: dashboard totals come from the database and stay right past 1,000 invoices.
import { beforeAll, describe, expect, it } from 'vitest'
import { invoiceTotals } from '../src/lib/format.js'
import { fetchInvoicesPage, PAGE_SIZE } from '../src/lib/queries.js'
import { makeClient, makeInvoice, newUser } from './helpers.js'

const TODAY = '2026-12-28'
const stats = async (sb) => {
  const { data, error } = await sb.rpc('dashboard_stats', { p_today: TODAY, p_tz: 'Europe/Istanbul' })
  if (error) throw new Error(error.message)
  return data
}

describe('dashboard totals', () => {
  let owner, client
  beforeAll(async () => {
    owner = await newUser('dash')
    client = await makeClient(owner.sb)
  })

  it('are all zero for a new account', async () => {
    const s = await stats(owner.sb)
    expect(s).toMatchObject({ currency: 'USD', invoice_count: 0, outstanding: 0, overdue: 0, paid_total: 0, paid_this_month: 0, drafts: 0, other_currencies: 0 })
    expect(s.months).toHaveLength(6)
  })

  it('agree to the cent with the totals shown on each invoice', async () => {
    const cases = [
      { tax_rate: 0, items: [{ description: 'a', quantity: 0.25, unit_price: 19.9 }] }, // 4.975 -> 4.98
      { tax_rate: 8.25, items: [{ description: 'a', quantity: 1, unit_price: 2.5 }] }, // tax 0.20625 -> 0.21
      { tax_rate: 20, items: [{ description: 'a', quantity: 3, unit_price: 333.33 }, { description: 'b', quantity: 1, unit_price: 149.99 }] },
      { tax_rate: 10, items: [{ description: 'a', quantity: 29.12, unit_price: 842.06 }, { description: 'b', quantity: 27.55, unit_price: 91.1 }, { description: 'c', quantity: 37.46, unit_price: 435.55 }] },
      { tax_rate: 7.5, items: [{ description: 'a', quantity: 2.5, unit_price: 15941.93 }] },
    ]
    let expected = 0
    for (const c of cases) {
      const invoice = await makeInvoice(owner.sb, client.id, { ...c, due_date: '2027-06-30' })
      await owner.sb.from('invoices').update({ status: 'sent' }).eq('id', invoice.id)
      expected += Math.round(invoiceTotals(c.items, c.tax_rate).total * 100)
    }
    const s = await stats(owner.sb)
    expect(Math.round(s.outstanding * 100)).toBe(expected)
    expect(s.outstanding_count).toBe(cases.length)
    expect(s.overdue_count).toBe(0)
  })

  it('count overdue, drafts, paid this month and other currencies correctly', async () => {
    const overdue = await makeInvoice(owner.sb, client.id, { due_date: '2026-12-27', issue_date: '2026-12-01' })
    await owner.sb.from('invoices').update({ status: 'sent' }).eq('id', overdue.id)
    await makeInvoice(owner.sb, client.id) // stays a draft
    const paid = await makeInvoice(owner.sb, client.id)
    await owner.sb.from('invoices').update({ status: 'paid', paid_at: new Date().toISOString() }).eq('id', paid.id)
    const foreign = await makeInvoice(owner.sb, client.id)
    await owner.sb.from('invoices').update({ currency: 'EUR', status: 'sent' }).eq('id', foreign.id)

    const s = await stats(owner.sb)
    expect(s.overdue).toBe(100)
    expect(s.overdue_count).toBe(1)
    expect(s.drafts).toBe(1)
    expect(s.paid_total).toBe(100)
    expect(s.paid_this_month).toBe(100)
    expect(s.months.at(-1).total).toBe(100)
    expect(s.other_currencies).toBe(1)
  })

  it('include every invoice in an account with more than 1,000 (the old limit)', async () => {
    const big = await newUser('big')
    const bigClient = await makeClient(big.sb)
    const rows = Array.from({ length: 1005 }, (_, i) => ({ client_id: bigClient.id, number: `BULK-${String(i).padStart(5, '0')}`, issue_date: '2026-12-01', due_date: '2026-12-31', status: 'sent' }))
    const { data: created, error } = await big.sb.from('invoices').insert(rows).select('id')
    expect(error).toBeNull()
    for (let i = 0; i < created.length; i += 500) {
      await big.sb.from('invoice_items').insert(created.slice(i, i + 500).map((r) => ({ invoice_id: r.id, description: 'Work', quantity: 1, unit_price: 100 })))
    }

    const s = await stats(big.sb)
    expect(s.invoice_count).toBe(1005)
    expect(s.outstanding_count).toBe(1005)
    expect(s.outstanding).toBe(100500)

    // The invoice list pages through all of them and reports the true count.
    const first = await fetchInvoicesPage(big.sb, { filter: 'all', page: 0, today: TODAY })
    expect(first.error).toBeNull()
    expect(first.data).toHaveLength(PAGE_SIZE)
    expect(first.count).toBe(1005)
    const last = await fetchInvoicesPage(big.sb, { filter: 'all', page: Math.floor(1004 / PAGE_SIZE), today: TODAY })
    expect(last.data).toHaveLength(1005 % PAGE_SIZE)
  }, 60000)

  it('filter the invoice list on the server', async () => {
    const count = async (filter) => (await fetchInvoicesPage(owner.sb, { filter, page: 0, today: TODAY })).count
    expect(await count('overdue')).toBe(1)
    expect(await count('draft')).toBe(1)
    expect(await count('paid')).toBe(1)
    expect(await count('sent')).toBe(6) // sent and not yet overdue
    expect(await count('all')).toBe(9)
  })

  it("never include another account's invoices", async () => {
    const other = await newUser('other')
    expect((await stats(other.sb)).invoice_count).toBe(0)
  })
})
