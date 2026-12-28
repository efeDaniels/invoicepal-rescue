// Re-test helper for REL-01. The audit's wide search (179,406,000 combinations) was run from a
// one-off script that was not kept, so it cannot be repeated exactly. This is a new, repeatable
// search over realistic hours and rates, plus the twelve failing examples the audit recorded.
// Reference arithmetic is exact: whole hundredths, rounded half up.
// Usage: node audit/retest/money-exhaustive.mjs
import { lineTotal } from '../../src/lib/format.js'

const exactCents = (qHundredths, pCents) => Math.floor((qHundredths * pCents + 50) / 100) // all integers below 2^53
let checked = 0, wrong = 0; const examples = []
function sweep(qFrom, qTo, qStep, pFrom, pTo, pStep) {
  for (let q = qFrom; q <= qTo; q += qStep) for (let p = pFrom; p <= pTo; p += pStep) {
    checked++
    const got = Math.round(lineTotal({ quantity: q / 100, unit_price: p / 100 }) * 100)
    if (got !== exactCents(q, p)) { wrong++; if (examples.length < 5) examples.push([q / 100, p / 100, got / 100, exactCents(q, p) / 100]) }
  }
}
sweep(25, 10000, 25, 5, 200000, 5) // quarter hours up to 100 h, rates 0.05 to 2,000.00 in 5-cent steps
sweep(1, 300, 1, 1, 30000, 1) // every quantity 0.01 to 3.00, every price 0.01 to 300.00
console.log(`combinations checked: ${checked.toLocaleString('en')}, wrong: ${wrong}`, examples)

const recorded = [[0.25, 8.7, 2.18], [0.25, 9.7, 2.43], [0.25, 16.9, 4.23], [0.25, 17.9, 4.48], [0.25, 18.9, 4.73], [0.25, 19.9, 4.98], [0.02, 200.75, 4.02], [0.02, 211.25, 4.23], [0.02, 213.25, 4.27], [0.02, 225.75, 4.52], [0.02, 238.25, 4.77], [0.02, 250.75, 5.02]]
const still = recorded.filter(([q, p, want]) => lineTotal({ quantity: q, unit_price: p }) !== want)
console.log(`the 12 failing examples recorded in the audit: ${12 - still.length} now correct, ${still.length} still wrong`)
