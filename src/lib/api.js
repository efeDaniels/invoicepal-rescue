import { supabase } from './supabase'

export const INVOICE_LIST_SELECT = '*, clients(name, company), invoice_items(quantity, unit_price)'

export function fetchInvoices() {
  return supabase.from('invoices').select(INVOICE_LIST_SELECT).order('created_at', { ascending: false })
}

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
