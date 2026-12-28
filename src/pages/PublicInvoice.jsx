import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { FileX, Printer } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { displayStatus } from '../lib/format'
import InvoiceDocument from '../components/InvoiceDocument'
import Logo from '../components/Logo'
import { Button, EmptyState, Spinner } from '../components/ui'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default function PublicInvoice() {
  const { token } = useParams()
  const [invoice, setInvoice] = useState(undefined) // undefined = loading, null = not available

  useEffect(() => {
    // Ask search engines not to index shared invoices.
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    return () => meta.remove()
  }, [])

  useEffect(() => {
    if (!UUID.test(token)) {
      setInvoice(null)
      return
    }
    supabase.rpc('get_public_invoice', { p_token: token }).then(({ data }) => {
      setInvoice(data ?? null)
      if (data?.number) document.title = `Invoice ${data.number}`
    })
  }, [token])

  return (
    <div className="mx-auto min-h-screen max-w-3xl px-4 py-8 sm:py-12 print:p-0">
      <div className="mb-6 flex items-center justify-between print:hidden">
        <Logo />
        {invoice && (
          <Button variant="secondary" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print / Save PDF
          </Button>
        )}
      </div>

      {invoice === undefined && <Spinner />}
      {invoice === null && (
        <EmptyState icon={FileX} title="This invoice isn't available" text="The link may be wrong, or the sender has turned sharing off." />
      )}
      {invoice && (
        <InvoiceDocument
          invoice={invoice}
          client={invoice.client}
          items={invoice.items}
          business={invoice.business}
          currency={invoice.business?.currency || 'USD'}
          status={displayStatus(invoice)}
        />
      )}

      <p className="mt-8 text-center text-xs text-zinc-400 print:hidden">Sent with InvoicePal</p>
    </div>
  )
}
