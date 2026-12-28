import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, MailCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { friendlyError } from '../lib/format'
import Logo from '../components/Logo'
import { Button, ErrorBanner, Field, inputClass } from '../components/ui'

// Set only on the public demo. When both are present the login page offers a one-click demo login.
// Anything in a VITE_ variable is public, so never put a real account here.
const demo = {
  email: import.meta.env.VITE_DEMO_EMAIL,
  password: import.meta.env.VITE_DEMO_PASSWORD,
}
const hasDemo = Boolean(demo.email && demo.password)

const perks = ['Create polished invoices in a minute', 'Share with a link — no PDF attachments', 'See who has paid at a glance']

export default function AuthPage({ mode }) {
  const isSignup = mode === 'signup'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmSent, setConfirmSent] = useState(false)
  const submitting = useRef(false)

  async function handleSubmit(e) {
    e.preventDefault()
    if (submitting.current) return
    setError('')
    if (isSignup && password.length < 8) {
      setError('Please use a password with at least 8 characters.')
      return
    }
    submitting.current = true
    setBusy(true)
    if (isSignup) {
      const { data, error: err } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { emailRedirectTo: window.location.origin },
      })
      if (err) setError(friendlyError(err))
      // With email confirmation enabled there is no session until the link is clicked.
      else if (!data.session) setConfirmSent(true)
    } else {
      const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (err) setError(friendlyError(err))
    }
    submitting.current = false
    setBusy(false)
  }

  // Fills the form with the demo account, so the visitor can see what was used, and signs in.
  async function signInAsDemo() {
    if (submitting.current) return
    setError('')
    setEmail(demo.email)
    setPassword(demo.password)
    submitting.current = true
    setBusy(true)
    const { error: err } = await supabase.auth.signInWithPassword({ email: demo.email, password: demo.password })
    if (err) setError(friendlyError(err))
    submitting.current = false
    setBusy(false)
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-zinc-950 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -top-32 -left-32 h-96 w-96 rounded-full bg-emerald-500/30 blur-3xl" />
        <div className="pointer-events-none absolute right-0 bottom-0 h-80 w-80 rounded-full bg-teal-400/20 blur-3xl" />
        <Logo className="relative !text-white" />
        <div className="relative">
          <h2 className="max-w-md text-4xl leading-tight font-semibold tracking-tight">Get paid without the paperwork.</h2>
          <ul className="mt-8 space-y-3 text-zinc-300">
            {perks.map((perk) => (
              <li key={perk} className="flex items-center gap-3">
                <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                {perk}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-zinc-400">Invoicing for freelancers.</p>
      </div>

      <div className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <Logo className="lg:hidden" />
          {confirmSent ? (
            <div className="mt-8 lg:mt-0">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                <MailCheck className="h-6 w-6" />
              </div>
              <h1 className="mt-5 text-2xl font-semibold tracking-tight">Check your inbox</h1>
              <p className="mt-2 text-sm text-zinc-600">
                We sent a confirmation link to <strong>{email}</strong>. Click it to activate your account, then log in.
              </p>
              <Link to="/login" className="mt-5 inline-block py-1 text-sm font-medium text-emerald-700 hover:underline">
                Back to log in
              </Link>
            </div>
          ) : (
            <>
              <h1 className="mt-8 text-2xl font-semibold tracking-tight lg:mt-0">{isSignup ? 'Create your account' : 'Welcome back'}</h1>
              <p className="mt-2 text-sm text-zinc-500">
                {isSignup ? 'Start sending invoices in minutes.' : 'Log in to manage your invoices.'}
              </p>
              {hasDemo && !isSignup && (
                <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                  <p className="text-sm text-emerald-900">
                    This is a public demo with invented data. It resets every night.
                  </p>
                  <Button type="button" onClick={signInAsDemo} disabled={busy} className="mt-3 w-full py-2.5">
                    Use the demo account
                  </Button>
                </div>
              )}
              <form onSubmit={handleSubmit} className="mt-8 space-y-4">
                <ErrorBanner message={error} />
                <Field label="Email">
                  <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} placeholder="you@example.com" />
                </Field>
                <Field label="Password" hint={isSignup ? 'At least 8 characters, with letters and numbers.' : undefined}>
                  <input
                    type="password"
                    required
                    autoComplete={isSignup ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={inputClass}
                  />
                </Field>
                <Button type="submit" variant="accent" loading={busy} className="w-full py-2.5">
                  {isSignup ? 'Create account' : 'Log in'}
                </Button>
                {!isSignup && (
                  <p className="text-center text-sm">
                    <Link to="/forgot-password" className="-my-1 inline-block py-1 font-medium text-emerald-700 hover:underline">
                      Forgot your password?
                    </Link>
                  </p>
                )}
              </form>
              <p className="mt-6 text-center text-sm text-zinc-500">
                {isSignup ? 'Already have an account? ' : "Don't have an account? "}
                <Link to={isSignup ? '/login' : '/signup'} className="-my-1 inline-block py-1 font-medium text-emerald-700 hover:underline">
                  {isSignup ? 'Log in' : 'Sign up'}
                </Link>
              </p>
            </>
          )}
        </div>
      </div>
    </main>
  )
}
