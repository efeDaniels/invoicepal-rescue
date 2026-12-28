import Logo from '../components/Logo'

export default function SetupNotice() {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-8 shadow-xs">
        <Logo />
        <h1 className="mt-6 text-xl font-semibold text-zinc-900">Almost there — connect Supabase</h1>
        <p className="mt-2 text-sm text-zinc-600">InvoicePal can't find your Supabase keys yet.</p>
        <ol className="mt-5 list-decimal space-y-2 pl-5 text-sm text-zinc-700">
          <li>
            Copy <code className="rounded bg-zinc-100 px-1.5 py-0.5">.env.example</code> to{' '}
            <code className="rounded bg-zinc-100 px-1.5 py-0.5">.env.local</code>.
          </li>
          <li>
            Fill in <code className="rounded bg-zinc-100 px-1.5 py-0.5">VITE_SUPABASE_URL</code> and{' '}
            <code className="rounded bg-zinc-100 px-1.5 py-0.5">VITE_SUPABASE_ANON_KEY</code> from your Supabase project settings.
          </li>
          <li>
            Apply the database migrations with <code className="rounded bg-zinc-100 px-1.5 py-0.5">npx supabase db push</code>.
          </li>
          <li>Restart the dev server.</li>
        </ol>
        <p className="mt-5 text-sm text-zinc-500">Full instructions are in README.md.</p>
      </div>
    </div>
  )
}
