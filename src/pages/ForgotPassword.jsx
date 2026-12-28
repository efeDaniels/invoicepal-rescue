import { useState } from 'react'
import { Link } from 'react-router-dom'
import { MailCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { friendlyError } from '../lib/format'
import Logo from '../components/Logo'
import { Button, ErrorBanner, Field, inputClass } from '../components/ui'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    setBusy(false)
    if (err) setError(friendlyError(err))
    else setSent(true)
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-12">
      <div className="w-full max-w-sm">
        <Logo />
        {sent ? (
          <div className="mt-8">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <MailCheck className="h-6 w-6" />
            </div>
            <h1 className="mt-5 text-2xl font-semibold tracking-tight">Check your inbox</h1>
            {/* The same message whether or not the address has an account, so nobody can probe for customers. */}
            <p className="mt-2 text-sm text-zinc-600">
              If <strong>{email}</strong> has an account, we have sent it a link to choose a new password. The link works for one hour.
            </p>
          </div>
        ) : (
          <>
            <h1 className="mt-8 text-2xl font-semibold tracking-tight">Forgot your password?</h1>
            <p className="mt-2 text-sm text-zinc-500">Enter your email and we will send you a link to choose a new one.</p>
            <form onSubmit={handleSubmit} className="mt-8 space-y-4">
              <ErrorBanner message={error} />
              <Field label="Email">
                <input type="email" required autoFocus autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} placeholder="you@example.com" />
              </Field>
              <Button type="submit" variant="accent" loading={busy} className="w-full py-2.5">
                Send reset link
              </Button>
            </form>
          </>
        )}
        <p className="mt-6 text-center text-sm text-zinc-500">
          <Link to="/login" className="-my-1 inline-block py-1 font-medium text-emerald-700 hover:underline">
            Back to log in
          </Link>
        </p>
      </div>
    </main>
  )
}
