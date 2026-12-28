import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

// The app shows a setup screen instead of crashing when the keys are missing.
export const isConfigured = Boolean(url && key)

// A request that gets no answer is given up after 15 seconds, so a screen can say so
// instead of showing a spinner forever. The timeout is reported as an ordinary "504" answer
// rather than thrown, because the client library retries thrown errors three more times,
// which would stretch the wait past a minute.
const TIMEOUT_MS = 15000
async function fetchWithTimeout(input, init = {}) {
  const timeout = AbortSignal.timeout(TIMEOUT_MS)
  const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout
  try {
    return await fetch(input, { ...init, signal })
  } catch (error) {
    if (!timeout.aborted) throw error
    return new Response(JSON.stringify({ code: 'timeout', message: 'The server took too long to answer. Please try again.' }), {
      status: 504,
      headers: { 'Content-Type': 'application/json' },
    })
  }
}

export const supabase = isConfigured ? createClient(url, key, { global: { fetch: fetchWithTimeout } }) : null
