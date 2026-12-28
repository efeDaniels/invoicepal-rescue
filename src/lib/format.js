export const CURRENCIES = ['USD', 'EUR', 'GBP', 'TRY', 'CAD', 'AUD', 'CHF', 'JPY', 'SEK', 'INR']

export function formatMoney(amount, currency = 'USD') {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount || 0)
  } catch {
    return `${(amount || 0).toFixed(2)} ${currency}`
  }
}

// Dates are stored as "YYYY-MM-DD". Parse them as local dates so they never shift by a day.
function parseDate(value) {
  const [y, m, d] = String(value).slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function formatDate(value) {
  if (!value) return '—'
  return parseDate(value).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

export function toISODate(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function todayISO() {
  return toISODate(new Date())
}

export function addDaysISO(days) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return toISODate(date)
}

// Money is calculated in whole numbers (hundredths) so that results are exact to the cent.
// Multiplying decimals directly loses precision: 0.25 * 19.90 came out as 4.97 instead of 4.98.
const hundredths = (value) => BigInt(Math.round((Number(value) || 0) * 100))
const divideHalfUp = (n, d) => (n * 2n + d) / (d * 2n)
const fromCents = (cents) => Number(cents) / 100

function lineTotalCents(item) {
  return divideHalfUp(hundredths(item.quantity) * hundredths(item.unit_price), 100n)
}

export function lineTotal(item) {
  return fromCents(lineTotalCents(item))
}

export function invoiceTotals(items = [], taxRate = 0) {
  const subtotal = items.reduce((sum, item) => sum + lineTotalCents(item), 0n)
  const tax = divideHalfUp(subtotal * hundredths(taxRate), 10000n)
  return { subtotal: fromCents(subtotal), tax: fromCents(tax), total: fromCents(subtotal + tax) }
}

// "overdue" is not stored: it is a sent invoice whose due date has passed.
export function displayStatus(invoice) {
  if (invoice.status === 'sent' && invoice.due_date && invoice.due_date < todayISO()) return 'overdue'
  return invoice.status
}

export function friendlyError(error) {
  if (!error) return ''
  if (error.code === '23505') return 'That invoice number is already in use. Please choose another one.'
  if (error.code === '23503') return 'This client still has invoices. Delete those invoices first.'
  if (error.code === '42P01' || error.code === 'PGRST205' || error.code === 'PGRST202') {
    return 'The database is not set up yet. Apply the migrations in supabase/migrations (see README).'
  }
  if (error.code === '23514') return 'One of the fields is too long or not valid. Please check what you entered.'
  if (error.code === 'weak_password') return 'Please choose a stronger password: at least 8 characters, with letters and numbers.'
  // Browsers word a dropped connection differently, and the client library prefixes the error name.
  const text = `${error.name || ''} ${error.message || ''}`
  if (/timed? ?out|TimeoutError|AbortError/i.test(text)) return 'The server took too long to answer. Please try again.'
  if (/Failed to fetch|NetworkError|Load failed|network/i.test(text)) return 'Could not reach the server. Check your internet connection.'
  return error.message || 'Something went wrong. Please try again.'
}
