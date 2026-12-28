import { useCallback, useEffect, useRef, useState } from 'react'
import { Pencil, Plus, Trash2, Users } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { fetchClients } from '../lib/api'
import { friendlyError } from '../lib/format'
import { Button, Card, EmptyState, ErrorBanner, Field, inputClass, LoadError, Modal, PageHeader, Spinner } from '../components/ui'

const emptyClient = { name: '', company: '', email: '', address: '' }

function ClientForm({ client, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: client?.name ?? '',
    company: client?.company ?? '',
    email: client?.email ?? '',
    address: client?.address ?? '',
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const saving = useRef(false) // set at once, so a second submit in the same instant is ignored
  const set = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }))

  async function handleSubmit(e) {
    e.preventDefault()
    if (saving.current) return
    saving.current = true
    setBusy(true)
    setError('')
    const values = {
      name: form.name.trim(),
      company: form.company.trim() || null,
      email: form.email.trim() || null,
      address: form.address.trim() || null,
    }
    const query = client?.id ? supabase.from('clients').update(values).eq('id', client.id) : supabase.from('clients').insert(values)
    const { error: err } = await query
    saving.current = false
    setBusy(false)
    if (err) setError(friendlyError(err))
    else onSaved()
  }

  return (
    <Modal title={client?.id ? 'Edit client' : 'New client'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <ErrorBanner message={error} />
        <Field label="Name">
          <input required autoFocus maxLength={200} value={form.name} onChange={set('name')} className={inputClass} placeholder="Jane Cooper" />
        </Field>
        <Field label="Company (optional)">
          <input maxLength={200} value={form.company} onChange={set('company')} className={inputClass} placeholder="Acme Inc." />
        </Field>
        <Field label="Email (optional)">
          <input type="email" maxLength={320} value={form.email} onChange={set('email')} className={inputClass} placeholder="jane@acme.com" />
        </Field>
        <Field label="Address (optional)">
          <textarea rows={3} maxLength={1000} value={form.address} onChange={set('address')} className={inputClass} />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="accent" loading={busy}>
            Save client
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export default function Clients() {
  const [clients, setClients] = useState(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null) // null = closed, object = open

  const load = useCallback(async () => {
    const { data, error: err } = await fetchClients()
    if (err) return setError(friendlyError(err))
    setError('')
    setClients(data ?? [])
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const closeForm = useCallback(() => setEditing(null), [])

  async function handleDelete(client) {
    if (!window.confirm(`Delete ${client.name}? This cannot be undone.`)) return
    setError('')
    const { error: err } = await supabase.from('clients').delete().eq('id', client.id)
    if (err) setError(friendlyError(err))
    else load()
  }

  if (error && !clients) {
    return (
      <>
        <PageHeader title="Clients" subtitle="The people and companies you bill." />
        <LoadError message={error} onRetry={() => { setError(''); load() }} />
      </>
    )
  }
  if (!clients) return <Spinner />

  return (
    <>
      <PageHeader title="Clients" subtitle="The people and companies you bill.">
        <Button variant="accent" onClick={() => setEditing(emptyClient)}>
          <Plus className="h-4 w-4" /> New client
        </Button>
      </PageHeader>
      <ErrorBanner message={error} />

      {clients.length === 0 && !error ? (
        <EmptyState icon={Users} title="No clients yet" text="Add your first client so you can send them an invoice.">
          <Button variant="accent" onClick={() => setEditing(emptyClient)}>
            <Plus className="h-4 w-4" /> New client
          </Button>
        </EmptyState>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {clients.map((client) => (
            <Card key={client.id} className="flex flex-col p-5">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-sm font-semibold text-emerald-700 uppercase">
                  {client.name.slice(0, 2)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-zinc-900">{client.name}</p>
                  <p className="truncate text-sm text-zinc-500">{client.company || '—'}</p>
                </div>
              </div>
              <p className="mt-4 truncate text-sm text-zinc-600">{client.email || 'No email'}</p>
              <div className="mt-4 flex gap-1 border-t border-zinc-100 pt-3">
                <Button variant="ghost" className="px-2.5 py-1.5" onClick={() => setEditing(client)}>
                  <Pencil className="h-4 w-4" /> Edit
                </Button>
                <Button variant="ghost" className="px-2.5 py-1.5 hover:!bg-red-50 hover:!text-red-600" onClick={() => handleDelete(client)}>
                  <Trash2 className="h-4 w-4" /> Delete
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {editing && (
        <ClientForm
          client={editing}
          onClose={closeForm}
          onSaved={() => {
            closeForm()
            load()
          }}
        />
      )}
    </>
  )
}
