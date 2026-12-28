import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { friendlyError } from '../lib/format'
import { useAuth } from '../context/AuthContext'
import Logo from '../components/Logo'
import { Button, ErrorBanner, Field, inputClass, Spinner } from '../components/ui'

// Reached from the link in the reset email. Opening that link signs the user in,
// so a session here means they proved they own the mailbox.
export default function ResetPassword() {
  const { session, loading } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    if (busy) return
    setError('')
    if (password.length < 8) return setError('Please use a password with at least 8 characters.')
    if (password !== confirm) return setError('The two passwords do not match.')
    setBusy(true)
    const { error: err } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (err) setError(friendlyError(err))
    else navigate('/', { replace: true })
  }

  if (loading) return <Spinner className="min-h-screen" />

  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-12">
      <div className="w-full max-w-sm">
        <Logo />
        {session ? (
          <>
            <h1 className="mt-8 text-2xl font-semibold tracking-tight">Choose a new password</h1>
            <p className="mt-2 text-sm text-zinc-500">For {session.user.email}.</p>
            <form onSubmit={handleSubmit} className="mt-8 space-y-4">
              <ErrorBanner message={error} />
              <Field label="New password" hint="At least 8 characters, with letters and numbers.">
                <input type="password" required autoFocus autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} />
              </Field>
              <Field label="Repeat new password">
                <input type="password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={inputClass} />
              </Field>
              <Button type="submit" variant="accent" loading={busy} className="w-full py-2.5">
                Save new password
              </Button>
            </form>
          </>
        ) : (
          <>
            <h1 className="mt-8 text-2xl font-semibold tracking-tight">This link has expired</h1>
            <p className="mt-2 text-sm text-zinc-600">Reset links work once and for one hour. Ask for a new one and use it straight away.</p>
            <Link to="/forgot-password" className="mt-5 inline-block py-1 text-sm font-medium text-emerald-700 hover:underline">
              Send a new link
            </Link>
          </>
        )}
      </div>
    </main>
  )
}
