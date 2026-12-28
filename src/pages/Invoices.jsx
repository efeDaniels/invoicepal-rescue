import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FileText, Plus } from 'lucide-react'
import { fetchInvoicesPage } from '../lib/api'
import { displayStatus, formatDate, formatMoney, friendlyError, invoiceTotals } from '../lib/format'
import { Button, buttonClass, Card, EmptyState, ErrorBanner, LoadError, PageHeader, Spinner, StatusBadge } from '../components/ui'

const filters = ['all', 'draft', 'sent', 'overdue', 'paid']

export default function Invoices() {
  const navigate = useNavigate()
  const [invoices, setInvoices] = useState(null)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')
  const [loadingMore, setLoadingMore] = useState(false)
  // Has this account ever created an invoice? Decides between the welcome screen and "no matches".
  const [hasAny, setHasAny] = useState(false)

  const [attempt, setAttempt] = useState(0)

  // The list is loaded a page at a time and filtered by the database, so it works for any number of invoices.
  useEffect(() => {
    let cancelled = false
    fetchInvoicesPage(filter, 0).then(({ data, error: err, count }) => {
      if (cancelled) return
      if (err) return setError(friendlyError(err))
      setError('')
      setInvoices(data ?? [])
      setTotal(count ?? 0)
      setPage(0)
      if (filter === 'all') setHasAny((count ?? 0) > 0)
    })
    return () => {
      cancelled = true
    }
  }, [filter, attempt])

  async function loadMore() {
    if (loadingMore) return
    setLoadingMore(true)
    const { data, error: err, count } = await fetchInvoicesPage(filter, page + 1)
    setLoadingMore(false)
    if (err) return setError(friendlyError(err))
    setInvoices((prev) => [...prev, ...(data ?? [])])
    setTotal(count ?? total)
    setPage(page + 1)
  }

  if (error && !invoices) {
    return (
      <>
        <PageHeader title="Invoices" subtitle="Everything you have billed." />
        <LoadError message={error} onRetry={() => { setError(''); setAttempt((n) => n + 1) }} />
      </>
    )
  }
  if (!invoices) return <Spinner />

  const visible = invoices

  return (
    <>
      <PageHeader title="Invoices" subtitle="Everything you have billed.">
        <Link to="/invoices/new" className={buttonClass('accent')}>
          <Plus className="h-4 w-4" /> New invoice
        </Link>
      </PageHeader>
      <ErrorBanner message={error} />

      {!hasAny && filter === 'all' && invoices.length === 0 && !error ? (
        <EmptyState icon={FileText} title="No invoices yet" text="Create your first invoice and share it with your client in seconds.">
          <Link to="/invoices/new" className={buttonClass('accent')}>
            <Plus className="h-4 w-4" /> New invoice
          </Link>
        </EmptyState>
      ) : (
        <>
          <div className="mb-4 flex gap-1 overflow-x-auto">
            {filters.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => setFilter(name)}
                className={`cursor-pointer rounded-full px-3.5 py-1.5 text-sm font-medium capitalize transition ${
                  filter === name ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:bg-zinc-200/60'
                }`}
              >
                {name}
              </button>
            ))}
          </div>
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-100 text-xs tracking-wide text-zinc-500 uppercase">
                  <tr>
                    <th className="px-5 py-3 font-medium">Invoice</th>
                    <th className="px-5 py-3 font-medium">Client</th>
                    <th className="px-5 py-3 font-medium">Due</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {visible.map((invoice) => (
                    <tr key={invoice.id} onClick={() => navigate(`/invoices/${invoice.id}`)} className="cursor-pointer hover:bg-zinc-50">
                      <td className="px-5 py-3.5 font-medium whitespace-nowrap text-zinc-900">
                        <Link to={`/invoices/${invoice.id}`} onClick={(e) => e.stopPropagation()} className="-my-1 inline-block py-1">
                          {invoice.number}
                        </Link>
                      </td>
                      <td className="px-5 py-3.5 text-zinc-600">{invoice.clients?.name}</td>
                      <td className="px-5 py-3.5 whitespace-nowrap text-zinc-600">{formatDate(invoice.due_date)}</td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={displayStatus(invoice)} />
                      </td>
                      <td className="px-5 py-3.5 text-right font-medium whitespace-nowrap text-zinc-900 tabular-nums">
                        {formatMoney(invoiceTotals(invoice.invoice_items, invoice.tax_rate).total, invoice.currency)}
                      </td>
                    </tr>
                  ))}
                  {visible.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center text-zinc-500">
                        No {filter} invoices.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-zinc-500">
            <span>
              Showing {invoices.length} of {total}
            </span>
            {invoices.length < total && (
              <Button variant="secondary" loading={loadingMore} onClick={loadMore}>
                Load more
              </Button>
            )}
          </div>
        </>
      )}
    </>
  )
}
