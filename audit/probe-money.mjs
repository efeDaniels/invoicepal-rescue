// Audit probe: is the invoice arithmetic in src/lib/format.js correct to the cent?
// Compares the app's own functions against exact integer arithmetic (no floating point)
// using round-half-up, the usual invoicing convention.
//
// Usage: node audit/probe-money.mjs

import { formatMoney, invoiceTotals, lineTotal } from '../src/lib/format.js'

// Exact reference. Quantities and prices have 2 decimals, tax rates 2 decimals.
const c = (x) => BigInt(Math.round(x * 100)) // 2-decimal number -> integer hundredths
const divRound = (num, den) => (num * 2n + den) / (den * 2n) // half up, positives only
function exact(items, taxRate) {
  let subtotal = 0n
  for (const it of items) subtotal += divRound(c(it.quantity) * c(it.unit_price), 100n) // cents
  const tax = divRound(subtotal * c(taxRate), 10000n)
  return { subtotal, tax, total: subtotal + tax }
}
const cents = (x) => BigInt(Math.round(x * 100))

// Deterministic pseudo-random generator so the run is repeatable.
let seed = 20261228
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
const money = (max) => Math.round(rnd() * max * 100) / 100

let lineChecks = 0, lineWrong = [], invChecks = 0, invWrong = []
// 1. Every single line: quantity x price
for (let i = 0; i < 200000; i++) {
  const it = { quantity: money(i % 3 ? 50 : 1000), unit_price: money(i % 2 ? 500 : 20000) }
  const want = divRound(c(it.quantity) * c(it.unit_price), 100n)
  lineChecks++
  if (cents(lineTotal(it)) !== want) lineWrong.push({ ...it, app: lineTotal(it), exact: Number(want) / 100 })
}
// 2. Whole invoices with tax
const rates = [0, 5, 7.5, 8.25, 10, 18, 19, 20, 21, 25]
for (let i = 0; i < 100000; i++) {
  const items = Array.from({ length: 1 + Math.floor(rnd() * 8) }, () => ({ quantity: money(40), unit_price: money(900) }))
  const rate = rates[i % rates.length]
  const app = invoiceTotals(items, rate), ref = exact(items, rate)
  invChecks++
  if (cents(app.subtotal) !== ref.subtotal || cents(app.tax) !== ref.tax || cents(app.total) !== ref.total) {
    invWrong.push({ rate, items, app, exact: { subtotal: Number(ref.subtotal) / 100, tax: Number(ref.tax) / 100, total: Number(ref.total) / 100 } })
  }
}
console.log(`line totals:    ${lineChecks} checked, ${lineWrong.length} wrong`)
for (const w of lineWrong.slice(0, 5)) console.log('   ', JSON.stringify(w))
console.log(`invoice totals: ${invChecks} checked, ${invWrong.length} wrong`)
for (const w of invWrong.slice(0, 3)) console.log('   ', JSON.stringify(w))

// 3. Classic floating-point traps
const traps = [
  [[{ quantity: 1, unit_price: 0.1 }, { quantity: 1, unit_price: 0.2 }], 0],
  [[{ quantity: 3, unit_price: 333.33 }, { quantity: 1, unit_price: 149.99 }], 20],
  [[{ quantity: 1.15, unit_price: 1.5 }], 0], // 1.725 exactly -> 1.73
  [[{ quantity: 0.35, unit_price: 0.3 }], 0], // 0.105 -> 0.11
  [[{ quantity: 1, unit_price: 1.45 }], 10], // tax 0.145 -> 0.15
  [[{ quantity: 1, unit_price: 2.5 }], 8.25], // tax 0.20625 -> 0.21
]
for (const [items, rate] of traps) {
  const app = invoiceTotals(items, rate), ref = exact(items, rate)
  const ok = cents(app.total) === ref.total && cents(app.tax) === ref.tax
  console.log(`${ok ? 'ok   ' : 'WRONG'} ${JSON.stringify(items)} tax ${rate}% -> app ${app.subtotal} + ${app.tax} = ${app.total}; exact ${Number(ref.subtotal) / 100} + ${Number(ref.tax) / 100} = ${Number(ref.total) / 100}`)
}

// 4. Dashboard-style running sums (src/pages/Dashboard.jsx adds totals without rounding)
let sum = 0, exactSum = 0n
for (let i = 0; i < 1000; i++) { const t = money(5000); sum += t; exactSum += c(t) }
console.log(`running sum of 1000 totals: app ${sum} -> shown as ${formatMoney(sum, 'USD')}; exact ${Number(exactSum) / 100}`)

// 5. Display: currencies without cents, and amounts beyond float precision
console.log(`JPY display of 1379.98: ${formatMoney(1379.98, 'JPY')}  (invoice maths still uses 2 decimals)`)
const huge = lineTotal({ quantity: 9999999999.99, unit_price: 9999999999.99 })
console.log(`huge line 9999999999.99 x 9999999999.99: app ${huge}; exact ${divRound(c(9999999999.99) * c(9999999999.99), 100n)} cents`)
