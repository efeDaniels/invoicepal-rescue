import { useEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { CURRENCIES, friendlyError } from '../lib/format'
import { useAuth } from '../context/AuthContext'
import { Button, Card, ErrorBanner, Field, inputClass, PageHeader } from '../components/ui'

export default function Settings() {
  const { user, profile, refreshProfile } = useAuth()
  const [form, setForm] = useState({ business_name: '', email: '', address: '', currency: 'USD' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const saving = useRef(false)

  useEffect(() => {
    setForm({
      business_name: profile?.business_name ?? '',
      email: profile?.email ?? user?.email ?? '',
      address: profile?.address ?? '',
      currency: profile?.currency ?? 'USD',
    })
  }, [profile, user])

  const set = (key) => (e) => {
    setSaved(false)
    setForm((prev) => ({ ...prev, [key]: e.target.value }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (saving.current) return
    saving.current = true
    setBusy(true)
    setError('')
    const { error: err } = await supabase.from('profiles').upsert({
      user_id: user.id,
      business_name: form.business_name.trim() || null,
      email: form.email.trim() || null,
      address: form.address.trim() || null,
      currency: form.currency,
      updated_at: new Date().toISOString(),
    })
    saving.current = false
    setBusy(false)
    if (err) {
      setError(friendlyError(err))
      return
    }
    await refreshProfile()
    setSaved(true)
  }

  return (
    <>
      <PageHeader title="Settings" subtitle="These details appear in the “From” section of your invoices." />
      <Card className="max-w-xl p-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <ErrorBanner message={error} />
          <Field label="Your name or business name">
            <input maxLength={200} value={form.business_name} onChange={set('business_name')} className={inputClass} placeholder="Jane Doe Design" />
          </Field>
          <Field label="Contact email" hint="Shown on invoices, including public links.">
            <input type="email" maxLength={320} value={form.email} onChange={set('email')} className={inputClass} />
          </Field>
          <Field label="Address">
            <textarea rows={3} maxLength={1000} value={form.address} onChange={set('address')} className={inputClass} />
          </Field>
          <Field label="Currency" hint="Used for new invoices and dashboard totals. Existing invoices keep their currency.">
            <select value={form.currency} onChange={set('currency')} className={inputClass}>
              {CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </Field>
          <div className="flex items-center gap-3 pt-2">
            <Button type="submit" variant="accent" loading={busy}>
              Save changes
            </Button>
            {saved && (
              <span className="flex items-center gap-1 text-sm text-emerald-700">
                <Check className="h-4 w-4" /> Saved
              </span>
            )}
          </div>
        </form>
      </Card>
    </>
  )
}
