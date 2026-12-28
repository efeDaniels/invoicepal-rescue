import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, Clock, FileText, Plus, Wallet } from 'lucide-react'
import { fetchDashboardStats, fetchRecentInvoices } from '../lib/api'
import { displayStatus, formatDate, formatMoney, friendlyError, invoiceTotals } from '../lib/format'
import { useAuth } from '../context/AuthContext'
import { buttonClass, Card, EmptyState, ErrorBanner, LoadError, PageHeader, Spinner, StatusBadge } from '../components/ui'

function StatCard({ label, value, hint, icon: Icon, tone }) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-zinc-500">{label}</span>
        <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${tone}`}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <p className="mt-3 text-2xl font-semibold tracking-tight text-zinc-900 tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-zinc-500">{hint}</p>
    </Card>
  )
}

export default function Dashboard() {
  const { currency } = useAuth()
  const [invoices, setInvoices] = useState(null)
  const [stats, setStats] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    // The totals are added up by the database; only the five newest invoices are downloaded.
    Promise.all([fetchDashboardStats(), fetchRecentInvoices()]).then(([statsRes, recentRes]) => {
      if (cancelled) return
      const err = statsRes.error || recentRes.error
      // On failure nothing is filled in: zeros would look like "you have earned nothing".
      if (err) return setError(friendlyError(err))
      setStats(statsRes.data)
      setInvoices(recentRes.data ?? [])
    })
    return () => {
      cancelled = true
    }
  }, [attempt])

  const retry = () => {
    setError('')
    setAttempt((n) => n + 1)
  }

  if (error && !invoices) {
    return (
      <>
        <PageHeader title="Dashboard" subtitle="How your business is doing right now." />
        <LoadError message={error} onRetry={retry} />
      </>
    )
  }
  if (!invoices) return <Spinner />

  const plural = (n) => `${n} invoice${n === 1 ? '' : 's'}`
  const empty = { outstanding: 0, outstanding_count: 0, overdue: 0, overdue_count: 0, paid_this_month: 0, paid_total: 0, paid_count: 0, drafts: 0, other_currencies: 0, months: [] }
  const totals = stats ?? empty
  const months = totals.months.map((m) => {
    const [year, month] = m.month.split('-').map(Number)
    return { key: m.month, total: m.total, label: new Date(year, month - 1, 1).toLocaleDateString(undefined, { month: 'short' }) }
  })
  const maxMonth = Math.max(...months.map((m) => m.total), 1)

  return (
    <>
      <PageHeader title="Dashboard" subtitle="How your business is doing right now.">
        <Link to="/invoices/new" className={buttonClass('accent')}>
          <Plus className="h-4 w-4" /> New invoice
        </Link>
      </PageHeader>
      <ErrorBanner message={error} />

      {invoices.length === 0 && !error ? (
        <EmptyState icon={FileText} title="Welcome to InvoicePal" text="Add a client, then create your first invoice. Your totals will show up here.">
          <div className="flex gap-2">
            <Link to="/clients" className={buttonClass('secondary')}>
              Add a client
            </Link>
            <Link to="/invoices/new" className={buttonClass('accent')}>
              Create invoice
            </Link>
          </div>
        </EmptyState>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Outstanding" value={formatMoney(totals.outstanding, currency)} hint={`${plural(totals.outstanding_count)} awaiting payment`} icon={Clock} tone="bg-sky-50 text-sky-600" />
            <StatCard label="Overdue" value={formatMoney(totals.overdue, currency)} hint={`${plural(totals.overdue_count)} past due`} icon={AlertTriangle} tone="bg-red-50 text-red-600" />
            <StatCard label="Paid this month" value={formatMoney(totals.paid_this_month, currency)} hint={`${totals.drafts} draft${totals.drafts === 1 ? '' : 's'} not sent yet`} icon={Wallet} tone="bg-emerald-50 text-emerald-600" />
            <StatCard label="Total paid" value={formatMoney(totals.paid_total, currency)} hint={`${plural(totals.paid_count)} paid`} icon={CheckCircle2} tone="bg-zinc-100 text-zinc-600" />
          </div>

          {totals.other_currencies > 0 && (
            <p className="mt-3 text-xs text-zinc-500">
              These totals are in {currency}. {plural(totals.other_currencies)} in other currencies {totals.other_currencies === 1 ? 'is' : 'are'} not included.
            </p>
          )}

          <div className="mt-6 grid gap-6 lg:grid-cols-5">
            <Card className="p-5 lg:col-span-2">
              <h2 className="text-sm font-semibold text-zinc-900">Payments received</h2>
              <p className="text-xs text-zinc-500">Last 6 months</p>
              <div className="mt-6 flex h-40 items-end gap-3">
                {months.map((month) => (
                  <div key={month.key} className="flex h-full flex-1 flex-col items-center justify-end gap-2" title={formatMoney(month.total, currency)}>
                    <div
                      className={`w-full rounded-md ${month.total > 0 ? 'bg-emerald-500' : 'bg-zinc-100'}`}
                      style={{ height: `${Math.max((month.total / maxMonth) * 100, 3)}%` }}
                    />
                    <span className="text-xs text-zinc-500">{month.label}</span>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="lg:col-span-3">
              <div className="flex items-center justify-between px-5 pt-5">
                <h2 className="text-sm font-semibold text-zinc-900">Recent invoices</h2>
                <Link to="/invoices" className="-my-1 inline-block py-1 text-sm font-medium text-emerald-700 hover:underline">
                  View all
                </Link>
              </div>
              <ul className="mt-3 divide-y divide-zinc-100">
                {invoices.map((invoice) => (
                  <li key={invoice.id}>
                    <Link to={`/invoices/${invoice.id}`} className="flex items-center justify-between gap-4 px-5 py-3 hover:bg-zinc-50">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-zinc-900">{invoice.clients?.name}</p>
                        <p className="text-xs text-zinc-500">
                          {invoice.number} · due {formatDate(invoice.due_date)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <StatusBadge status={displayStatus(invoice)} />
                        <span className="text-sm font-medium text-zinc-900 tabular-nums">
                          {formatMoney(invoiceTotals(invoice.invoice_items, invoice.tax_rate).total, invoice.currency)}
                        </span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </>
      )}
    </>
  )
}
