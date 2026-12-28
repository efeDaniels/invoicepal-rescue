// SEC-02: the password rules are enforced by the server, not only by the sign-up form.
import { describe, expect, it } from 'vitest'
import { anonClient } from './helpers.js'

const signUp = (password) => anonClient().auth.signUp({ email: `pw-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`, password })

describe('password rules', () => {
  it('rejects a 6-character password', async () => {
    expect((await signUp('abc123')).error?.code).toBe('weak_password')
  })
  it('rejects a 7-character password', async () => {
    expect((await signUp('abc1234')).error?.code).toBe('weak_password')
  })
  it('rejects "password" and other letters-only passwords', async () => {
    expect((await signUp('password')).error?.code).toBe('weak_password')
    expect((await signUp('correcthorse')).error?.code).toBe('weak_password')
  })
  it('rejects digits-only passwords', async () => {
    expect((await signUp('1234567890')).error?.code).toBe('weak_password')
  })
  it('accepts 8 characters with letters and numbers', async () => {
    expect((await signUp('abcd1234')).error).toBeNull()
  })
})
