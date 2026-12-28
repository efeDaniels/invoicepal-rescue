import { ReceiptText } from 'lucide-react'

export default function Logo({ className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2 text-lg font-semibold tracking-tight text-zinc-900 ${className}`}>
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
        <ReceiptText className="h-4.5 w-4.5" />
      </span>
      InvoicePal
    </span>
  )
}
