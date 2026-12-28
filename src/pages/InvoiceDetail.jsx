import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Check, CheckCircle2, Copy, ExternalLink, Link2, Pencil, Printer, Send, Trash2, Undo2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { fetchInvoice } from '../lib/api'
import { displayStatus, friendlyError } from '../lib/format'
import { useAuth } from '../context/AuthContext'
import InvoiceDocument from '../components/InvoiceDocument'
import { Button, buttonClass, Card, EmptyState, ErrorBanner, inputClass, LoadError, Spinner } from '../components/ui'

export default function InvoiceDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { profile } = useAuth()
  const [invoice, setInvoice] = useState(undefined) // undefined = loading, null = not found
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [copied, setCopied] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)

  const load = useCallback(async () => {
    const { data, error: err } = await fetchInvoice(id)
    if (err) {
      // Could not load is not the same as "does not exist": say which.
      setError(friendlyError(err))
      setLoadFailed(true)
      return
    }
    setLoadFailed(false)
    setInvoice(data ?? null)
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  async function update(action, values) {
    setBusy(action)
    setError('')
    const { error: err } = await supabase.from('invoices').update(values).eq('id', id)
    if (err) setError(friendlyError(err))
    else await load()
    setBusy('')
  }

  async function handleDelete() {
    if (!window.confirm(`Delete invoice ${invoice.number}? This cannot be undone.`)) return
    setBusy('delete')
    const { error: err } = await supabase.from('invoices').delete().eq('id', id)
    setBusy('')
    if (err) setError(friendlyError(err))
    else navigate('/invoices')
  }

  if (loadFailed && !invoice) return <LoadError message={error} onRetry={() => { setError(''); setLoadFailed(false); load() }} />
  if (invoice === undefined) return <Spinner />
  if (invoice === null) {
    return (
      <>
        <ErrorBanner message={error} />
        <EmptyState title="Invoice not found" text="It may have been deleted.">
          <Link to="/invoices" className={buttonClass('secondary')}>
            Back to invoices
          </Link>
        </EmptyState>
      </>
    )
  }

  const status = displayStatus(invoice)
  const shareUrl = invoice.share_token ? `${window.location.origin}/i/${invoice.share_token}` : ''

  function createLink() {
    // A draft is unfinished by definition: make sure sharing it is deliberate.
    if (invoice.status === 'draft' && !window.confirm('This invoice is still a draft. Share it with a public link anyway?')) return
    update('share', { share_token: crypto.randomUUID() })
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('Could not copy automatically. Select the link and copy it manually.')
    }
  }

  return (
    <>
      <div className="print:hidden">
        <Link to="/invoices" className="-mt-1 mb-3 inline-flex items-center gap-1.5 py-1 text-sm text-zinc-500 hover:text-zinc-900">
          <ArrowLeft className="h-4 w-4" /> Invoices
        </Link>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">{invoice.number}</h1>
          <div className="flex flex-wrap items-center gap-2">
            {invoice.status === 'draft' && (
              <Button variant="secondary" loading={busy === 'sent'} onClick={() => update('sent', { status: 'sent' })}>
                <Send className="h-4 w-4" /> Mark as sent
              </Button>
            )}
            {invoice.status !== 'paid' ? (
              <Button variant="accent" loading={busy === 'paid'} onClick={() => update('paid', { status: 'paid', paid_at: new Date().toISOString() })}>
                <CheckCircle2 className="h-4 w-4" /> Mark as paid
              </Button>
            ) : (
              <Button variant="secondary" loading={busy === 'unpaid'} onClick={() => update('unpaid', { status: 'sent', paid_at: null })}>
                <Undo2 className="h-4 w-4" /> Mark as unpaid
              </Button>
            )}
            {invoice.status !== 'paid' && (
              <Link to={`/invoices/${id}/edit`} className={buttonClass('secondary')}>
                <Pencil className="h-4 w-4" /> Edit
              </Link>
            )}
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer className="h-4 w-4" /> Print / PDF
            </Button>
            {invoice.status !== 'paid' && (
              <Button variant="danger" loading={busy === 'delete'} onClick={handleDelete} aria-label="Delete invoice">
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
        <ErrorBanner message={error} />
        {invoice.status === 'paid' && (
          <p className="mb-4 text-sm text-zinc-500">This invoice is paid, so it is locked. To edit or delete it, mark it as unpaid first.</p>
        )}
        {!profile?.business_name && (
          <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            Your invoices don't show who they are from yet.{' '}
            <Link to="/settings" className="-my-1 inline-block py-1 font-medium underline">
              Add your business details
            </Link>
            .
          </p>
        )}

        <Card className="mb-6 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <Link2 className="h-4.5 w-4.5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-zinc-900">Public link</p>
                <p className="text-sm text-zinc-500">
                  {shareUrl ? 'Anyone with this link can view this invoice (read-only).' : 'Create a link your client can open without an account.'}
                </p>
              </div>
            </div>
            {shareUrl ? (
              <Button variant="ghost" loading={busy === 'unshare'} onClick={() => update('unshare', { share_token: null })}>
                Turn off link
              </Button>
            ) : (
              <Button variant="secondary" loading={busy === 'share'} onClick={createLink}>
                Create link
              </Button>
            )}
          </div>
          {shareUrl && (
            <div className="mt-4 flex flex-wrap gap-2">
              <input readOnly value={shareUrl} onFocus={(e) => e.target.select()} aria-label="Public link" className={`${inputClass} min-w-0 flex-1 bg-zinc-50 font-mono text-xs`} />
              <Button variant="secondary" onClick={copyLink}>
                {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                {copied ? 'Copied' : 'Copy'}
              </Button>
              <a href={shareUrl} target="_blank" rel="noreferrer" className={buttonClass('secondary')}>
                <ExternalLink className="h-4 w-4" /> Open
              </a>
            </div>
          )}
        </Card>
      </div>

      <InvoiceDocument
        invoice={invoice}
        client={invoice.clients}
        items={invoice.invoice_items}
        business={profile}
        currency={invoice.currency}
        status={status}
      />
    </>
  )
}
