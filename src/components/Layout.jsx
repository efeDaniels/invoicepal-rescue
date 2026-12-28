import { Suspense } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { FileText, LayoutDashboard, LogOut, Settings, Users } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import Logo from './Logo'
import { Spinner } from './ui'

const nav = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/invoices', label: 'Invoices', icon: FileText },
  { to: '/clients', label: 'Clients', icon: Users },
  { to: '/settings', label: 'Settings', icon: Settings },
]

export default function Layout() {
  const { user, signOut } = useAuth()

  return (
    <div className="min-h-screen md:flex">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-zinc-900 focus:shadow-lg focus:ring-2 focus:ring-emerald-700">
        Skip to content
      </a>
      {/* Sidebar (desktop) */}
      <aside className="fixed inset-y-0 hidden w-60 flex-col border-r border-zinc-200 bg-white px-4 py-6 md:flex print:hidden">
        <Logo className="px-2" />
        <nav className="mt-8 flex flex-1 flex-col gap-1">
          {nav.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  isActive ? 'bg-zinc-100 text-zinc-900' : 'text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900'
                }`
              }
            >
              <Icon className="h-4.5 w-4.5" />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-zinc-100 pt-4">
          <p className="truncate px-2 text-xs text-zinc-500" title={user?.email}>
            {user?.email}
          </p>
          <button
            type="button"
            onClick={signOut}
            className="mt-2 flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900"
          >
            <LogOut className="h-4.5 w-4.5" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Top bar (mobile) */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-zinc-200 bg-white/90 px-4 py-3 backdrop-blur md:hidden print:hidden">
        <Logo />
        <button type="button" onClick={signOut} aria-label="Sign out" className="cursor-pointer rounded-lg p-2 text-zinc-500 hover:bg-zinc-100">
          <LogOut className="h-5 w-5" />
        </button>
      </header>

      <main id="main" tabIndex={-1} className="flex-1 focus:outline-none px-4 pt-6 pb-24 md:ml-60 md:px-10 md:py-10 print:m-0 print:p-0">
        <div className="mx-auto max-w-5xl">
          {/* Keeps the sidebar on screen while the next page's code loads. */}
          <Suspense fallback={<Spinner />}>
            <Outlet />
          </Suspense>
        </div>
      </main>

      {/* Tab bar (mobile) */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-zinc-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden print:hidden">
        {nav.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium ${isActive ? 'text-emerald-700' : 'text-zinc-600'}`
            }
          >
            <Icon className="h-5 w-5" />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
