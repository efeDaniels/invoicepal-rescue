import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, Clock, FileText, Plus, Wallet } from 'lucide-react'
import { fetchInvoices } from '../lib/api'
import { displayStatus, formatDate, formatMoney, friendlyError, invoiceTotals } from '../lib/format'
import { useAuth } from '../context/AuthContext'
import { buttonClass, Card, EmptyState, ErrorBanner, PageHeader, Spinner, StatusBadge } from '../components/ui'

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
  const [error, setError] = useState('')

  useEffect(() => {
    fetchInvoices().then(({ data, error: err }) => {
      if (err) setError(friendlyError(err))
      setInvoices(data ?? [])
    })
  }, [])

  const stats = useMemo(() => {
    const now = new Date()
    const months = []
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      months.push({ key: `${d.getFullYear()}-${d.getMonth()}`, label: d.toLocaleDateString(undefined, { month: 'short' }), total: 0 })
    }
    const result = { outstanding: 0, outstandingCount: 0, overdue: 0, overdueCount: 0, paidThisMonth: 0, paidTotal: 0, paidCount: 0, drafts: 0, months, otherCurrencies: 0 }

    for (const invoice of invoices ?? []) {
      // Amounts in different currencies cannot be added together: totals cover the account's currency only.
      if (invoice.currency !== currency) {
        result.otherCurrencies += 1
        continue
      }
      const { total } = invoiceTotals(invoice.invoice_items, invoice.tax_rate)
      const status = displayStatus(invoice)
      if (status === 'draft') result.drafts += 1
      if (status === 'sent' || status === 'overdue') {
        result.outstanding += total
        result.outstandingCount += 1
      }
      if (status === 'overdue') {
        result.overdue += total
        result.overdueCount += 1
      }
      if (status === 'paid') {
        result.paidTotal += total
        result.paidCount += 1
        const paidAt = new Date(invoice.paid_at || invoice.created_at)
        const bucket = months.find((m) => m.key === `${paidAt.getFullYear()}-${paidAt.getMonth()}`)
        if (bucket) bucket.total += total
        if (paidAt.getFullYear() === now.getFullYear() && paidAt.getMonth() === now.getMonth()) result.paidThisMonth += total
      }
    }
    return result
  }, [invoices, currency])

  if (!invoices) return <Spinner />

  const plural = (n) => `${n} invoice${n === 1 ? '' : 's'}`
  const maxMonth = Math.max(...stats.months.map((m) => m.total), 1)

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
            <StatCard label="Outstanding" value={formatMoney(stats.outstanding, currency)} hint={`${plural(stats.outstandingCount)} awaiting payment`} icon={Clock} tone="bg-sky-50 text-sky-600" />
            <StatCard label="Overdue" value={formatMoney(stats.overdue, currency)} hint={`${plural(stats.overdueCount)} past due`} icon={AlertTriangle} tone="bg-red-50 text-red-600" />
            <StatCard label="Paid this month" value={formatMoney(stats.paidThisMonth, currency)} hint={`${stats.drafts} draft${stats.drafts === 1 ? '' : 's'} not sent yet`} icon={Wallet} tone="bg-emerald-50 text-emerald-600" />
            <StatCard label="Total paid" value={formatMoney(stats.paidTotal, currency)} hint={`${plural(stats.paidCount)} paid`} icon={CheckCircle2} tone="bg-zinc-100 text-zinc-600" />
          </div>

          {stats.otherCurrencies > 0 && (
            <p className="mt-3 text-xs text-zinc-500">
              These totals are in {currency}. {plural(stats.otherCurrencies)} in other currencies {stats.otherCurrencies === 1 ? 'is' : 'are'} not included.
            </p>
          )}

          <div className="mt-6 grid gap-6 lg:grid-cols-5">
            <Card className="p-5 lg:col-span-2">
              <h2 className="text-sm font-semibold text-zinc-900">Payments received</h2>
              <p className="text-xs text-zinc-500">Last 6 months</p>
              <div className="mt-6 flex h-40 items-end gap-3">
                {stats.months.map((month) => (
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
                <Link to="/invoices" className="text-sm font-medium text-emerald-700 hover:underline">
                  View all
                </Link>
              </div>
              <ul className="mt-3 divide-y divide-zinc-100">
                {invoices.slice(0, 5).map((invoice) => (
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
