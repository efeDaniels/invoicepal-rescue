import { supabase } from './supabase'
import { todayISO } from './format'
import * as queries from './queries'

export const fetchInvoicesPage = (filter, page) => queries.fetchInvoicesPage(supabase, { filter, page, today: todayISO() })
export const fetchRecentInvoices = () => queries.fetchRecentInvoices(supabase)
export const fetchDashboardStats = () =>
  queries.fetchDashboardStats(supabase, { today: todayISO(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone })

export function fetchInvoice(id) {
  return supabase
    .from('invoices')
    .select('*, clients(*), invoice_items(*)')
    .eq('id', id)
    .order('position', { referencedTable: 'invoice_items' })
    .maybeSingle()
}

export function fetchClients() {
  return supabase.from('clients').select('*').order('name')
}
