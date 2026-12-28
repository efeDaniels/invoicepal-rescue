import { Component } from 'react'
import { reportError } from '../lib/monitoring'

// Catches a crash on any screen and shows a way forward instead of a blank white page.
export default class ErrorBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error, info) {
    reportError(error, { componentStack: info?.componentStack })
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main role="alert" className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
        <h1 className="text-xl font-semibold text-zinc-900">Something went wrong</h1>
        <p className="mt-2 max-w-sm text-sm text-zinc-600">This screen hit an unexpected problem. Your data is safe. Reloading usually fixes it.</p>
        <div className="mt-6 flex gap-2">
          <button type="button" onClick={() => window.location.reload()} className="cursor-pointer rounded-lg bg-emerald-700 px-3.5 py-2 text-sm font-medium text-white hover:bg-emerald-800">
            Reload
          </button>
          <a href="/" className="rounded-lg bg-white px-3.5 py-2 text-sm font-medium text-zinc-800 ring-1 ring-zinc-200 ring-inset hover:bg-zinc-50">
            Go to the dashboard
          </a>
        </div>
      </main>
    )
  }
}
