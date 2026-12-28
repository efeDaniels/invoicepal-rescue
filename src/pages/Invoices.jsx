import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FileText, Plus } from 'lucide-react'
import { fetchInvoices } from '../lib/api'
import { displayStatus, formatDate, formatMoney, friendlyError, invoiceTotals } from '../lib/format'
import { useAuth } from '../context/AuthContext'
import { buttonClass, Card, EmptyState, ErrorBanner, PageHeader, Spinner, StatusBadge } from '../components/ui'

const filters = ['all', 'draft', 'sent', 'overdue', 'paid']

export default function Invoices() {
  const { currency } = useAuth()
  const navigate = useNavigate()
  const [invoices, setInvoices] = useState(null)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')

  useEffect(() => {
    fetchInvoices().then(({ data, error: err }) => {
      if (err) setError(friendlyError(err))
      setInvoices(data ?? [])
    })
  }, [])

  if (!invoices) return <Spinner />

  const visible = invoices.filter((invoice) => filter === 'all' || displayStatus(invoice) === filter)

  return (
    <>
      <PageHeader title="Invoices" subtitle="Everything you have billed.">
        <Link to="/invoices/new" className={buttonClass('accent')}>
          <Plus className="h-4 w-4" /> New invoice
        </Link>
      </PageHeader>
      <ErrorBanner message={error} />

      {invoices.length === 0 && !error ? (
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
                        <Link to={`/invoices/${invoice.id}`} onClick={(e) => e.stopPropagation()}>
                          {invoice.number}
                        </Link>
                      </td>
                      <td className="px-5 py-3.5 text-zinc-600">{invoice.clients?.name}</td>
                      <td className="px-5 py-3.5 whitespace-nowrap text-zinc-600">{formatDate(invoice.due_date)}</td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={displayStatus(invoice)} />
                      </td>
                      <td className="px-5 py-3.5 text-right font-medium whitespace-nowrap text-zinc-900 tabular-nums">
                        {formatMoney(invoiceTotals(invoice.invoice_items, invoice.tax_rate).total, currency)}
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
        </>
      )}
    </>
  )
}
