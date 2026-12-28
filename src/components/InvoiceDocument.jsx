import { formatDate, formatMoney, invoiceTotals, lineTotal } from '../lib/format'
import { StatusBadge } from './ui'

// The printable invoice "paper". Used by both the private detail page and the public link.
export default function InvoiceDocument({ invoice, client, business, items, currency, status }) {
  const { subtotal, tax, total } = invoiceTotals(items, invoice.tax_rate)
  const taxRate = Number(invoice.tax_rate) || 0

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs sm:p-10 print:rounded-none print:border-0 print:p-0 print:shadow-none">
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div>
          <p className="text-xs font-semibold tracking-widest text-emerald-700 uppercase">Invoice</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900">{invoice.number}</p>
          <div className="mt-2">
            <StatusBadge status={status} />
          </div>
        </div>
        <div className="text-sm text-zinc-600 sm:text-right">
          {business?.business_name && <p className="text-base font-semibold text-zinc-900">{business.business_name}</p>}
          {business?.email && <p>{business.email}</p>}
          {business?.address && <p className="whitespace-pre-line">{business.address}</p>}
        </div>
      </div>

      <div className="mt-10 grid gap-6 text-sm sm:grid-cols-3">
        <div>
          <p className="text-xs font-medium tracking-wide text-zinc-500 uppercase">Billed to</p>
          <p className="mt-1.5 font-medium text-zinc-900">{client?.name}</p>
          {client?.company && <p className="text-zinc-600">{client.company}</p>}
          {client?.email && <p className="text-zinc-600">{client.email}</p>}
          {client?.address && <p className="whitespace-pre-line text-zinc-600">{client.address}</p>}
        </div>
        <div>
          <p className="text-xs font-medium tracking-wide text-zinc-500 uppercase">Issued</p>
          <p className="mt-1.5 text-zinc-900">{formatDate(invoice.issue_date)}</p>
        </div>
        <div>
          <p className="text-xs font-medium tracking-wide text-zinc-500 uppercase">Due</p>
          <p className="mt-1.5 text-zinc-900">{formatDate(invoice.due_date)}</p>
        </div>
      </div>

      {/* Scrolls sideways on a phone, so it must be reachable by keyboard too. */}
      <div className="mt-10 overflow-x-auto" tabIndex={0} role="region" aria-label="Line items">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zinc-200 text-xs tracking-wide text-zinc-500 uppercase">
            <tr>
              <th className="py-2.5 pr-4 font-medium">Description</th>
              <th className="px-4 py-2.5 text-right font-medium">Qty</th>
              <th className="px-4 py-2.5 text-right font-medium">Price</th>
              <th className="py-2.5 pl-4 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {items.map((item, index) => (
              <tr key={item.id ?? index}>
                <td className="py-3 pr-4 whitespace-pre-line text-zinc-900">{item.description}</td>
                <td className="px-4 py-3 text-right text-zinc-600 tabular-nums">{Number(item.quantity)}</td>
                <td className="px-4 py-3 text-right whitespace-nowrap text-zinc-600 tabular-nums">{formatMoney(Number(item.unit_price), currency)}</td>
                <td className="py-3 pl-4 text-right font-medium whitespace-nowrap text-zinc-900 tabular-nums">{formatMoney(lineTotal(item), currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-6 flex justify-end">
        <dl className="w-full max-w-xs space-y-2 text-sm">
          <div className="flex justify-between text-zinc-600">
            <dt>Subtotal</dt>
            <dd className="tabular-nums">{formatMoney(subtotal, currency)}</dd>
          </div>
          {taxRate > 0 && (
            <div className="flex justify-between text-zinc-600">
              <dt>Tax ({taxRate}%)</dt>
              <dd className="tabular-nums">{formatMoney(tax, currency)}</dd>
            </div>
          )}
          <div className="flex justify-between border-t border-zinc-200 pt-3 text-base font-semibold text-zinc-900">
            <dt>Total</dt>
            <dd className="tabular-nums">{formatMoney(total, currency)}</dd>
          </div>
        </dl>
      </div>

      {invoice.notes && (
        <div className="mt-10 border-t border-zinc-100 pt-6">
          <p className="text-xs font-medium tracking-wide text-zinc-500 uppercase">Notes</p>
          <p className="mt-1.5 text-sm whitespace-pre-line text-zinc-600">{invoice.notes}</p>
        </div>
      )}
    </div>
  )
}
