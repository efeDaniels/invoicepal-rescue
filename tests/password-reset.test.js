// SEC-01: a user who forgot their password can get back in, end to end:
// request the email, follow the link from the (local) mailbox, set a new password, log in.
import { describe, expect, it } from 'vitest'
import { MAILPIT_URL, TEST_PASSWORD, anonClient, newUser } from './helpers.js'

const RESET_PAGE = 'http://localhost:5173/reset-password'

async function resetLinkFor(email) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const search = await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`).then((r) => r.json())
    const id = search.messages?.[0]?.ID
    if (id) {
      const message = await fetch(`${MAILPIT_URL}/api/v1/message/${id}`).then((r) => r.json())
      const link = (message.HTML || message.Text).match(/https?:\/\/[^"'\s<>]+\/auth\/v1\/verify[^"'\s<>]+/)?.[0]
      if (link) return link.replaceAll('&amp;', '&')
    }
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error(`no reset email arrived for ${email}`)
}

describe('password reset', () => {
  it('lets a user set a new password from the emailed link', async () => {
    const { email } = await newUser('reset')
    const visitor = anonClient()

    const request = await visitor.auth.resetPasswordForEmail(email, { redirectTo: RESET_PAGE })
    expect(request.error).toBeNull()

    // Following the link must land on the app's reset page, carrying a signed-in session.
    const link = await resetLinkFor(email)
    const response = await fetch(link, { redirect: 'manual' })
    const location = response.headers.get('location')
    expect(location.startsWith(`${RESET_PAGE}#`)).toBe(true)
    const params = new URLSearchParams(location.split('#')[1])
    expect(params.get('type')).toBe('recovery')

    const recovered = anonClient()
    const session = await recovered.auth.setSession({ access_token: params.get('access_token'), refresh_token: params.get('refresh_token') })
    expect(session.error).toBeNull()
    const NEW_PASSWORD = 'Brand-new-password-2'
    expect((await recovered.auth.updateUser({ password: NEW_PASSWORD })).error).toBeNull()

    expect((await anonClient().auth.signInWithPassword({ email, password: NEW_PASSWORD })).error).toBeNull()
    expect((await anonClient().auth.signInWithPassword({ email, password: TEST_PASSWORD })).error).toBeTruthy()
  })

  it('gives the same answer for an address with no account', async () => {
    const request = await anonClient().auth.resetPasswordForEmail(`nobody-${Date.now()}@example.com`, { redirectTo: RESET_PAGE })
    expect(request.error).toBeNull()
  })

  it('cannot reuse a reset link', async () => {
    const { email } = await newUser('reuse')
    await anonClient().auth.resetPasswordForEmail(email, { redirectTo: RESET_PAGE })
    const link = await resetLinkFor(email)
    await fetch(link, { redirect: 'manual' })
    const second = await fetch(link, { redirect: 'manual' })
    expect(second.headers.get('location')).toContain('error')
  })
})
