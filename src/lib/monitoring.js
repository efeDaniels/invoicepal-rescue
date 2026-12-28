// Error tracking (Sentry). Does nothing unless VITE_SENTRY_DSN is set, so local development
// and tests send nothing. The library is loaded on demand to keep the first download small.
const dsn = import.meta.env.VITE_SENTRY_DSN

// Share links are secrets: /i/<token> must never be stored in an error report.
const scrub = (text) => (typeof text === 'string' ? text.replace(/\/i\/[0-9a-f-]{36}/gi, '/i/[share-token]') : text)

let sentry = null
const ready = dsn
  ? import('@sentry/react').then((Sentry) => {
      Sentry.init({
        dsn,
        environment: import.meta.env.MODE,
        sendDefaultPii: false,
        tracesSampleRate: 0,
        beforeBreadcrumb(crumb) {
          if (crumb.data?.url) crumb.data.url = scrub(crumb.data.url)
          if (crumb.data?.to) crumb.data.to = scrub(crumb.data.to)
          if (crumb.data?.from) crumb.data.from = scrub(crumb.data.from)
          return crumb
        },
        beforeSend(event) {
          if (event.request?.url) event.request.url = scrub(event.request.url)
          return event
        },
      })
      sentry = Sentry
    })
  : null

export const monitoringEnabled = Boolean(dsn)

// Report an error the app caught itself. Uncaught errors are reported automatically.
export function reportError(error, context) {
  if (!ready) return
  ready.then(() => sentry?.captureException(error, context ? { extra: context } : undefined)).catch(() => {})
}
