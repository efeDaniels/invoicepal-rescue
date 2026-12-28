import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { isConfigured } from './lib/supabase'
import Layout from './components/Layout'
import { LoadError, Spinner } from './components/ui'
import SetupNotice from './pages/SetupNotice'
import AuthPage from './pages/AuthPage'
import Dashboard from './pages/Dashboard'
import Invoices from './pages/Invoices'
import InvoiceEditor from './pages/InvoiceEditor'
import InvoiceDetail from './pages/InvoiceDetail'
import Clients from './pages/Clients'
import Settings from './pages/Settings'
import PublicInvoice from './pages/PublicInvoice'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'

function RequireAuth() {
  const { session, loading, profileStatus, retryProfile } = useAuth()
  const location = useLocation()
  if (loading) return <Spinner className="min-h-screen" />
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  // Wait for the account settings (they carry the currency) instead of guessing US dollars.
  if (profileStatus === 'loading') return <Spinner className="min-h-screen" />
  if (profileStatus === 'error') {
    return <LoadError className="min-h-screen justify-center" message="Your account settings could not be loaded. Check your connection and try again." onRetry={retryProfile} />
  }
  return <Outlet />
}

function GuestOnly() {
  const { session, loading } = useAuth()
  const location = useLocation()
  if (loading) return <Spinner className="min-h-screen" />
  if (session) return <Navigate to={location.state?.from || '/'} replace />
  return <Outlet />
}

export default function App() {
  if (!isConfigured) return <SetupNotice />

  return (
    <Routes>
      {/* Public, read-only invoice page. No account needed. */}
      <Route path="/i/:token" element={<PublicInvoice />} />

      <Route
        element={
          <AuthProvider>
            <Outlet />
          </AuthProvider>
        }
      >
        <Route element={<GuestOnly />}>
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/signup" element={<AuthPage mode="signup" />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
        </Route>
        {/* Opened from the reset email, which signs the user in: reachable with or without a session. */}
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route element={<RequireAuth />}>
          <Route element={<Layout />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/invoices" element={<Invoices />} />
            <Route path="/invoices/new" element={<InvoiceEditor />} />
            <Route path="/invoices/:id" element={<InvoiceDetail />} />
            <Route path="/invoices/:id/edit" element={<InvoiceEditor />} />
            <Route path="/clients" element={<Clients />} />
            <Route path="/settings" element={<Settings />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
