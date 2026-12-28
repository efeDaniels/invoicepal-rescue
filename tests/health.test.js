// OPS-02: the health check answers without an account and reveals nothing.
import { describe, expect, it } from 'vitest'
import { ANON_KEY, SUPABASE_URL, anonClient } from './helpers.js'

describe('health check', () => {
  it('answers "ok" to a visitor', async () => {
    const { data, error } = await anonClient().rpc('health')
    expect(error).toBeNull()
    expect(Object.keys(data).sort()).toEqual(['status', 'time'])
    expect(data.status).toBe('ok')
  })

  it('works as a plain URL, the way an uptime monitor calls it', async () => {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/health?apikey=${ANON_KEY}`)
    expect(response.status).toBe(200)
    expect((await response.json()).status).toBe('ok')
  })
})
