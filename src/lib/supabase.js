import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

// The app shows a setup screen instead of crashing when the keys are missing.
export const isConfigured = Boolean(url && key)

export const supabase = isConfigured ? createClient(url, key) : null
