// Invoice arithmetic must be right to the cent. The reference here is exact integer
// arithmetic with round-half-up; it never touches floating point.
import { describe, expect, it } from 'vitest'
import { invoiceTotals, lineTotal } from '../src/lib/format.js'

const cents = (amount) => Math.round(amount * 100)
const halfUp = (n, d) => (n * 2n + d) / (d * 2n)

describe('line totals', () => {
  it('rounds a half cent up (REL-01: 0.25 x 19.90 was 4.97)', () => {
    expect(lineTotal({ quantity: 0.25, unit_price: 19.9 })).toBe(4.98)
    expect(lineTotal({ quantity: '0.25', unit_price: '19.90' })).toBe(4.98)
    expect(lineTotal({ quantity: 2.5, unit_price: 15941.93 })).toBe(39854.83)
    expect(lineTotal({ quantity: 0.02, unit_price: 200.75 })).toBe(4.02)
  })

  it('handles the classic floating-point traps', () => {
    expect(lineTotal({ quantity: 1.15, unit_price: 1.5 })).toBe(1.73)
    expect(lineTotal({ quantity: 0.35, unit_price: 0.3 })).toBe(0.11)
    expect(lineTotal({ quantity: 3, unit_price: 333.33 })).toBe(999.99)
  })

  it('treats blank or invalid input as zero', () => {
    expect(lineTotal({ quantity: '', unit_price: '10' })).toBe(0)
    expect(lineTotal({ quantity: 'abc', unit_price: 10 })).toBe(0)
    expect(lineTotal({})).toBe(0)
  })

  it('matches exact arithmetic for every quantity up to 3.00 and price up to 200.00', () => {
    let wrong = 0
    let firstWrong = null
    for (let q = 1; q <= 300; q++) {
      for (let p = 1; p <= 20000; p++) {
        const exact = Number(halfUp(BigInt(q) * BigInt(p), 100n))
        const app = cents(lineTotal({ quantity: q / 100, unit_price: p / 100 }))
        if (app !== exact && ++wrong === 1) firstWrong = { quantity: q / 100, unit_price: p / 100, app: app / 100, exact: exact / 100 }
      }
    }
    expect(firstWrong).toBeNull()
    expect(wrong).toBe(0)
  })

  it('stays exact for very large amounts', () => {
    expect(lineTotal({ quantity: 914.5, unit_price: 17383.67 })).toBe(15897366.22)
  })
})

describe('invoice totals', () => {
  it('adds lines and tax to the cent', () => {
    expect(invoiceTotals([{ quantity: 1, unit_price: 0.1 }, { quantity: 1, unit_price: 0.2 }], 0)).toEqual({ subtotal: 0.3, tax: 0, total: 0.3 })
    expect(invoiceTotals([{ quantity: 3, unit_price: 333.33 }, { quantity: 1, unit_price: 149.99 }], 20)).toEqual({ subtotal: 1149.98, tax: 230, total: 1379.98 })
    expect(invoiceTotals([{ quantity: 1, unit_price: 1.45 }], 10)).toEqual({ subtotal: 1.45, tax: 0.15, total: 1.6 })
    expect(invoiceTotals([{ quantity: 1, unit_price: 2.5 }], 8.25)).toEqual({ subtotal: 2.5, tax: 0.21, total: 2.71 })
  })

  it('fixes the multi-line cases the audit found wrong', () => {
    const items = [{ quantity: 29.12, unit_price: 842.06 }, { quantity: 27.55, unit_price: 91.1 }, { quantity: 37.46, unit_price: 435.55 }]
    expect(invoiceTotals(items, 10)).toEqual({ subtotal: 43346.3, tax: 4334.63, total: 47680.93 })
  })

  it('copes with no items and no tax rate', () => {
    expect(invoiceTotals()).toEqual({ subtotal: 0, tax: 0, total: 0 })
    expect(invoiceTotals([{ quantity: 2, unit_price: 50 }], '')).toEqual({ subtotal: 100, tax: 0, total: 100 })
  })
})
