// REL-04: connection problems are explained in plain words, never as raw error text.
import { describe, expect, it } from 'vitest'
import { friendlyError } from '../src/lib/format.js'

describe('friendlyError', () => {
  it('recognises a dropped connection however the browser words it', () => {
    const offline = 'Could not reach the server. Check your internet connection.'
    expect(friendlyError({ message: 'TypeError: Failed to fetch' })).toBe(offline) // what the client library actually returns
    expect(friendlyError({ message: 'Failed to fetch' })).toBe(offline)
    expect(friendlyError({ message: 'NetworkError when attempting to fetch resource.' })).toBe(offline) // Firefox
    expect(friendlyError({ message: 'Load failed' })).toBe(offline) // Safari
  })

  it('recognises a request that timed out', () => {
    const slow = 'The server took too long to answer. Please try again.'
    expect(friendlyError({ name: 'TimeoutError', message: 'signal timed out' })).toBe(slow)
    expect(friendlyError({ message: 'TimeoutError: The operation timed out.' })).toBe(slow)
    expect(friendlyError({ message: 'AbortError: The user aborted a request.' })).toBe(slow)
  })

  it('keeps the specific messages for known database errors', () => {
    expect(friendlyError({ code: '23505', message: 'duplicate key' })).toContain('already in use')
    expect(friendlyError({ code: '23503', message: 'fk' })).toContain('still has invoices')
    expect(friendlyError({ code: '23514', message: 'check' })).toContain('too long or not valid')
    expect(friendlyError({ code: 'weak_password', message: 'weak' })).toContain('stronger password')
  })

  it('passes through messages written for users and copes with nothing', () => {
    expect(friendlyError({ code: 'P0001', message: 'A paid invoice cannot be deleted. Mark it as unpaid first.' })).toBe('A paid invoice cannot be deleted. Mark it as unpaid first.')
    expect(friendlyError(null)).toBe('')
    expect(friendlyError({})).toBe('Something went wrong. Please try again.')
  })
})
