import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Plus, Trash2, Users } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { fetchClients, fetchInvoice } from '../lib/api'
import { addDaysISO, formatMoney, friendlyError, invoiceTotals, lineTotal, todayISO } from '../lib/format'
import { useAuth } from '../context/AuthContext'
import { Button, buttonClass, Card, EmptyState, ErrorBanner, Field, inputClass, PageHeader, Spinner } from '../components/ui'

let rowKey = 0
const newItem = () => ({ key: ++rowKey, description: '', quantity: '1', unit_price: '' })

// "INV-0007" -> "INV-0008". Falls back to INV-0001 when there is nothing to continue from.
function nextNumber(last) {
  const match = last?.match(/^(.*?)(\d+)$/)
  if (!match) return 'INV-0001'
  return match[1] + String(Number(match[2]) + 1).padStart(match[2].length, '0')
}

export default function InvoiceEditor() {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const navigate = useNavigate()
  const { currency: accountCurrency } = useAuth()

  const [clients, setClients] = useState(null)
  const [form, setForm] = useState({ client_id: '', number: '', issue_date: todayISO(), due_date: addDaysISO(14), tax_rate: '0', notes: '' })
  const [items, setItems] = useState([newItem()])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const saving = useRef(false) // set at once, so a second submit in the same instant is ignored
  const [missing, setMissing] = useState(false)
  const [locked, setLocked] = useState(false)
  // An existing invoice keeps the currency it was issued in; a new one uses the account's.
  const [invoiceCurrency, setInvoiceCurrency] = useState(null)
  const currency = invoiceCurrency || accountCurrency

  useEffect(() => {
    let cancelled = false
    async function load() {
      const [clientsRes, invoiceRes, lastRes] = await Promise.all([
        fetchClients(),
        isEdit ? fetchInvoice(id) : Promise.resolve({ data: null }),
        isEdit ? Promise.resolve({ data: null }) : supabase.from('invoices').select('number').order('created_at', { ascending: false }).limit(1).maybeSingle(),
      ])
      if (cancelled) return
      const err = clientsRes.error || invoiceRes.error || lastRes.error
      if (err) setError(friendlyError(err))
      setClients(clientsRes.data ?? [])

      if (isEdit) {
        const invoice = invoiceRes.data
        if (!invoice) {
          setMissing(!invoiceRes.error)
          return
        }
        setInvoiceCurrency(invoice.currency)
        setLocked(invoice.status === 'paid')
        setForm({
          client_id: invoice.client_id,
          number: invoice.number,
          issue_date: invoice.issue_date,
          due_date: invoice.due_date,
          tax_rate: String(Number(invoice.tax_rate)),
          notes: invoice.notes ?? '',
        })
        setItems(
          invoice.invoice_items.length
            ? invoice.invoice_items.map((item) => ({
                key: ++rowKey,
                description: item.description,
                quantity: String(Number(item.quantity)),
                unit_price: String(Number(item.unit_price)),
              }))
            : [newItem()],
        )
      } else {
        setForm((prev) => ({ ...prev, number: nextNumber(lastRes.data?.number) }))
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [id, isEdit])

  const set = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }))
  const setItem = (key, field) => (e) => setItems((prev) => prev.map((item) => (item.key === key ? { ...item, [field]: e.target.value } : item)))
  const removeItem = (key) => setItems((prev) => (prev.length > 1 ? prev.filter((item) => item.key !== key) : prev))

  const totals = invoiceTotals(items, form.tax_rate)

  async function handleSubmit(e) {
    e.preventDefault()
    if (saving.current) return
    setError('')
    const cleanItems = items
      .filter((item) => item.description.trim())
      .map((item) => ({
        description: item.description.trim(),
        quantity: Number(item.quantity) || 0,
        unit_price: Number(item.unit_price) || 0,
      }))
    if (!form.client_id) return setError('Please choose a client.')
    if (cleanItems.length === 0) return setError('Add at least one line item with a description.')
    if (form.due_date < form.issue_date) return setError('The due date cannot be before the issue date.')

    saving.current = true
    setBusy(true)
    // One database call saves the invoice and its line items together (all or nothing).
    const { data: savedId, error: err } = await supabase.rpc('save_invoice', {
      p_id: isEdit ? id : null,
      p_invoice: {
        client_id: form.client_id,
        number: form.number.trim(),
        issue_date: form.issue_date,
        due_date: form.due_date,
        tax_rate: Number(form.tax_rate) || 0,
        notes: form.notes.trim(),
      },
      p_items: cleanItems,
    })
    saving.current = false
    setBusy(false)
    if (err) setError(friendlyError(err))
    else navigate(`/invoices/${savedId}`)
  }

  if (missing) {
    return (
      <EmptyState title="Invoice not found" text="It may have been deleted.">
        <Link to="/invoices" className={buttonClass('secondary')}>
          Back to invoices
        </Link>
      </EmptyState>
    )
  }
  if (locked) {
    return (
      <EmptyState title="This invoice is paid" text="Paid invoices are locked. Mark it as unpaid first if you need to change it.">
        <Link to={`/invoices/${id}`} className={buttonClass('secondary')}>
          Back to the invoice
        </Link>
      </EmptyState>
    )
  }
  if (!clients) return <Spinner />

  if (clients.length === 0 && !error) {
    return (
      <>
        <PageHeader title="New invoice" />
        <EmptyState icon={Users} title="Add a client first" text="An invoice needs someone to bill. Add a client, then come back here.">
          <Link to="/clients" className={buttonClass('accent')}>
            Go to clients
          </Link>
        </EmptyState>
      </>
    )
  }

  const backTo = isEdit ? `/invoices/${id}` : '/invoices'

  return (
    <form onSubmit={handleSubmit}>
      <Link to={backTo} className="-mt-1 mb-3 inline-flex items-center gap-1.5 py-1 text-sm text-zinc-500 hover:text-zinc-900">
        <ArrowLeft className="h-4 w-4" /> Back
      </Link>
      <PageHeader title={isEdit ? `Edit ${form.number}` : 'New invoice'}>
        <Link to={backTo} className={buttonClass('secondary')}>
          Cancel
        </Link>
        <Button type="submit" variant="accent" loading={busy}>
          Save invoice
        </Button>
      </PageHeader>
      <ErrorBanner message={error} />

      <Card className="p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Client">
            <select required value={form.client_id} onChange={set('client_id')} className={inputClass}>
              <option value="">Select a client…</option>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name}
                  {client.company ? ` — ${client.company}` : ''}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Invoice number">
            <input required maxLength={50} value={form.number} onChange={set('number')} className={inputClass} />
          </Field>
          <Field label="Issue date">
            <input type="date" required value={form.issue_date} onChange={set('issue_date')} className={inputClass} />
          </Field>
          <Field label="Due date">
            <input type="date" required value={form.due_date} onChange={set('due_date')} className={inputClass} />
          </Field>
        </div>
      </Card>

      <Card className="mt-6 p-6">
        <h2 className="text-sm font-semibold text-zinc-900">Line items</h2>
        <div className="mt-4 space-y-3">
          <div className="hidden grid-cols-[1fr_5rem_8rem_8rem_2.25rem] gap-3 text-xs font-medium tracking-wide text-zinc-500 uppercase sm:grid">
            <span>Description</span>
            <span className="text-right">Qty</span>
            <span className="text-right">Price</span>
            <span className="text-right">Amount</span>
            <span />
          </div>
          {items.map((item) => (
            <div key={item.key} className="grid grid-cols-[1fr_1fr_2.25rem] items-center gap-3 border-b border-zinc-100 pb-3 sm:grid-cols-[1fr_5rem_8rem_8rem_2.25rem] sm:border-0 sm:pb-0">
              <input
                aria-label="Description"
                maxLength={1000}
                value={item.description}
                onChange={setItem(item.key, 'description')}
                className={`${inputClass} col-span-3 sm:col-span-1`}
                placeholder="Website design"
              />
              <input aria-label="Quantity" type="number" min="0" step="0.01" value={item.quantity} onChange={setItem(item.key, 'quantity')} className={`${inputClass} sm:text-right`} placeholder="Qty" />
              <input aria-label="Unit price" type="number" min="0" step="0.01" value={item.unit_price} onChange={setItem(item.key, 'unit_price')} className={`${inputClass} sm:text-right`} placeholder="Price" />
              <span className="hidden text-right text-sm font-medium text-zinc-900 tabular-nums sm:block">{formatMoney(lineTotal(item), currency)}</span>
              <button
                type="button"
                onClick={() => removeItem(item.key)}
                disabled={items.length === 1}
                aria-label="Remove line item"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-zinc-400 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-30"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
        <Button variant="secondary" className="mt-4" disabled={items.length >= 200} onClick={() => setItems((prev) => [...prev, newItem()])}>
          <Plus className="h-4 w-4" /> Add line item
        </Button>

        <div className="mt-8 grid gap-6 border-t border-zinc-100 pt-6 sm:grid-cols-2">
          <Field label="Notes (shown on the invoice)">
            <textarea rows={4} maxLength={5000} value={form.notes} onChange={set('notes')} className={inputClass} placeholder="Payment details, thank-you note…" />
          </Field>
          <div className="space-y-3 text-sm sm:pl-10">
            <div className="flex items-center justify-between text-zinc-600">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatMoney(totals.subtotal, currency)}</span>
            </div>
            <div className="flex items-center justify-between gap-3 text-zinc-600">
              <label htmlFor="tax_rate">Tax rate (%)</label>
              <input id="tax_rate" type="number" min="0" max="100" step="0.01" value={form.tax_rate} onChange={set('tax_rate')} className={`${inputClass} !w-24 text-right`} />
            </div>
            <div className="flex items-center justify-between text-zinc-600">
              <span>Tax</span>
              <span className="tabular-nums">{formatMoney(totals.tax, currency)}</span>
            </div>
            <div className="flex items-center justify-between border-t border-zinc-200 pt-3 text-base font-semibold text-zinc-900">
              <span>Total</span>
              <span className="tabular-nums">{formatMoney(totals.total, currency)}</span>
            </div>
          </div>
        </div>
      </Card>
    </form>
  )
}
