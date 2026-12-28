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

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100

export function lineTotal(item) {
  return round2((Number(item.quantity) || 0) * (Number(item.unit_price) || 0))
}

export function invoiceTotals(items = [], taxRate = 0) {
  const subtotal = round2(items.reduce((sum, item) => sum + lineTotal(item), 0))
  const tax = round2((subtotal * (Number(taxRate) || 0)) / 100)
  return { subtotal, tax, total: round2(subtotal + tax) }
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
    return 'The database is not set up yet. Run supabase/schema.sql in the Supabase SQL Editor (see README).'
  }
  if (error.message === 'Failed to fetch') return 'Could not reach the server. Check your internet connection.'
  return error.message || 'Something went wrong. Please try again.'
}
