// Database queries, written against a Supabase client that is passed in, so the same code
// runs in the app and in the tests.

export const PAGE_SIZE = 50
export const INVOICE_LIST_SELECT = '*, clients(name, company), invoice_items(quantity, unit_price)'

// One page of the invoice list, newest first, with the total number of matches.
// "overdue" is not stored: it is a sent invoice whose due date has passed.
export function fetchInvoicesPage(sb, { filter = 'all', page = 0, today }) {
  let query = sb.from('invoices').select(INVOICE_LIST_SELECT, { count: 'exact' })
  if (filter === 'draft' || filter === 'paid') query = query.eq('status', filter)
  if (filter === 'sent') query = query.eq('status', 'sent').gte('due_date', today)
  if (filter === 'overdue') query = query.eq('status', 'sent').lt('due_date', today)
  const from = page * PAGE_SIZE
  return query.order('created_at', { ascending: false }).order('id').range(from, from + PAGE_SIZE - 1)
}

export function fetchRecentInvoices(sb, limit = 5) {
  return sb.from('invoices').select(INVOICE_LIST_SELECT).order('created_at', { ascending: false }).order('id').limit(limit)
}

// Totals are added up by the database, so they cover every invoice however many there are.
export function fetchDashboardStats(sb, { today, timeZone }) {
  return sb.rpc('dashboard_stats', { p_today: today, p_tz: timeZone || 'UTC' })
}
