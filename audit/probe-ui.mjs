// Audit probe (browser): screenshots, phone layout, keyboard, contrast, failure handling.
// Usage: node ui.mjs <baseUrl> <outDir> <aliceShareToken>
import fs from 'node:fs'
import puppeteer from 'puppeteer-core'
import { AxePuppeteer } from '@axe-core/puppeteer'

const [base, outDir, aliceToken] = process.argv.slice(2)
const shots = `${outDir}/screenshots`
fs.mkdirSync(shots, { recursive: true })
const log = {}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' })

async function session(email, password, viewport) {
  const ctx = await browser.createBrowserContext()
  const page = await ctx.newPage()
  await page.setViewport(viewport)
  page.on('dialog', (d) => d.accept())
  await page.goto(`${base}/login`, { waitUntil: 'networkidle0' })
  await page.type('input[type=email]', email)
  await page.type('input[type=password]', password)
  await page.click('button[type=submit]')
  await page.waitForFunction(() => location.pathname === '/', { timeout: 15000 })
  await page.waitForNetworkIdle()
  return { ctx, page }
}
const DESKTOP = { width: 1280, height: 800 }
const PHONE = { width: 375, height: 812, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
const go = async (page, path) => { await page.goto(`${base}${path}`, { waitUntil: 'networkidle0' }); await sleep(250) }
const shot = (page, name, full = true) => page.screenshot({ path: `${shots}/${name}.png`, fullPage: full })

// ---------------------------------------------------------------- 1. screenshots + axe + layout
const alice = await session('alice@example.com', 'local-demo-alice-1', DESKTOP)
const ids = await alice.page.evaluate(async () => {
  const k = Object.keys(localStorage).find((x) => x.includes('auth-token'))
  return JSON.parse(localStorage.getItem(k)).access_token
}).then(async (tok) => {
  const r = await fetch(`${process.env.SB_URL}/rest/v1/invoices?select=id,number,status&order=number`, { headers: { apikey: process.env.SB_ANON, Authorization: `Bearer ${tok}` } })
  return r.json()
})
const paid = ids.find((i) => i.status === 'paid'), sent = ids.find((i) => i.number === 'INV-0003')
const routes = [
  ['dashboard', '/'], ['invoices', '/invoices'], ['invoice-detail', `/invoices/${sent.id}`], ['invoice-paid', `/invoices/${paid.id}`],
  ['invoice-new', '/invoices/new'], ['invoice-edit', `/invoices/${sent.id}/edit`], ['clients', '/clients'], ['settings', '/settings'],
]
log.axe = {}; log.layout = {}
async function inspect(page, name, form) {
  const axe = await new AxePuppeteer(page).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
  log.axe[`${name}-${form}`] = axe.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, sample: v.nodes[0]?.html.slice(0, 140), detail: v.nodes[0]?.any?.[0]?.message?.slice(0, 160) }))
  log.layout[`${name}-${form}`] = await page.evaluate(() => {
    const vw = window.innerWidth
    const small = [...document.querySelectorAll('a,button,input,select,textarea')].filter((el) => {
      const r = el.getBoundingClientRect()
      return r.width > 0 && r.height > 0 && (r.width < 24 || r.height < 24)
    }).map((el) => `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') || el.innerText || el.value || '').trim().slice(0, 24)}" ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`)
    const under44 = [...document.querySelectorAll('a,button')].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.height < 44) }).length
    return { viewport: vw, pageWidth: document.documentElement.scrollWidth, horizontalScroll: document.documentElement.scrollWidth > vw, targetsUnder24px: small, linksButtonsUnder44pxTall: under44 }
  })
}
for (const [name, path] of routes) { await go(alice.page, path); await shot(alice.page, `before-desktop-${name}`); await inspect(alice.page, name, 'desktop') }
// client modal
await go(alice.page, '/clients')
await alice.page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('New client')).click())
await sleep(300); await shot(alice.page, 'before-desktop-client-modal'); await inspect(alice.page, 'client-modal', 'desktop')

// keyboard: does Tab stay inside the open dialog? where does focus go on close?
{
  const trail = []
  for (let i = 0; i < 12; i++) {
    await alice.page.keyboard.press('Tab')
    trail.push(await alice.page.evaluate(() => { const a = document.activeElement; return { inDialog: Boolean(a.closest('[role=dialog]')), el: `${a.tagName.toLowerCase()}:${(a.getAttribute('aria-label') || a.innerText || a.placeholder || a.getAttribute('href') || '').trim().slice(0, 20)}` } }))
  }
  await alice.page.keyboard.press('Escape'); await sleep(200)
  const after = await alice.page.evaluate(() => `${document.activeElement.tagName.toLowerCase()}:${(document.activeElement.innerText || '').trim().slice(0, 20)}`)
  log.keyboardModal = { tabStops: trail.map((t) => `${t.inDialog ? 'in ' : 'OUT'} ${t.el}`), escapedDialog: trail.some((t) => !t.inDialog), dialogClosedOnEsc: !(await alice.page.$('[role=dialog]')), focusAfterClose: after }
}
// keyboard: can a row in the invoice list be opened without a mouse? is focus visible?
{
  await go(alice.page, '/invoices')
  const stops = []
  for (let i = 0; i < 14; i++) {
    await alice.page.keyboard.press('Tab')
    stops.push(await alice.page.evaluate(() => { const a = document.activeElement; const cs = getComputedStyle(a); return `${a.tagName.toLowerCase()}:${(a.getAttribute('aria-label') || a.innerText || '').trim().slice(0, 16)}|outline:${cs.outlineStyle} ${cs.outlineWidth}|shadow:${cs.boxShadow === 'none' ? 'none' : 'yes'}` }))
  }
  log.keyboardInvoices = stops
  const skip = await alice.page.evaluate(() => Boolean([...document.querySelectorAll('a')].find((a) => /skip/i.test(a.innerText))))
  log.skipLink = skip
}

// phone
const phone = await session('alice@example.com', 'local-demo-alice-1', PHONE)
for (const [name, path] of routes) { await go(phone.page, path); await shot(phone.page, `before-phone-${name}`); await inspect(phone.page, name, 'phone') }
await go(phone.page, `/i/${aliceToken}`); await shot(phone.page, 'before-phone-public-invoice'); await inspect(phone.page, 'public-invoice', 'phone')
await go(alice.page, `/i/${aliceToken}`); await shot(alice.page, 'before-desktop-public-invoice'); await inspect(alice.page, 'public-invoice', 'desktop')
{
  const anonCtx = await browser.createBrowserContext(); const p = await anonCtx.newPage(); await p.setViewport(DESKTOP)
  await go(p, '/login'); await shot(p, 'before-desktop-login'); await inspect(p, 'login', 'desktop')
  await go(p, '/signup'); await shot(p, 'before-desktop-signup')
  // form feedback: submit sign-up with a short password, and log in with a wrong one
  await p.type('input[type=email]', 'someone@example.com'); await p.type('input[type=password]', 'short'); await p.click('button[type=submit]'); await sleep(400)
  log.signupShortPassword = await p.evaluate(() => document.querySelector('[role=alert]')?.innerText ?? null)
  await go(p, '/login'); await p.type('input[type=email]', 'alice@example.com'); await p.type('input[type=password]', 'wrong-password'); await p.click('button[type=submit]'); await sleep(900)
  log.loginWrongPassword = await p.evaluate(() => document.querySelector('[role=alert]')?.innerText ?? null)
  log.forgotPasswordLink = await p.evaluate(() => Boolean([...document.querySelectorAll('a,button')].find((a) => /forgot|reset/i.test(a.innerText))))
  await shot(p, 'before-desktop-login-error')
  await p.setViewport(PHONE); await go(p, '/login'); await shot(p, 'before-phone-login'); await inspect(p, 'login', 'phone')
  // unknown share link
  await go(p, '/i/00000000-0000-4000-8000-000000000000'); log.unknownShareLink = await p.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 160))
  // protected page while signed out
  await go(p, '/invoices'); log.signedOutRedirect = await p.evaluate(() => location.pathname)
  await anonCtx.close()
}

// ---------------------------------------------------------------- 2. failure handling
async function withRules(email, password, rule, path, waitMs, fn) {
  const s = await session(email, password, DESKTOP)
  await s.page.setRequestInterception(true)
  s.page.on('request', (req) => { const act = rule(req.url()); if (act === 'abort') req.abort('internetdisconnected'); else if (act === 'hang') { /* never answered */ } else if (act === '500') req.respond({ status: 500, contentType: 'application/json', body: '{"message":"Internal Server Error"}' }); else req.continue() })
  await s.page.goto(`${base}${path}`, { waitUntil: 'domcontentloaded' })
  await sleep(waitMs)
  const res = await fn(s.page)
  await s.ctx.close()
  return res
}
const text = (page) => page.evaluate(() => ({ alert: [...document.querySelectorAll('[role=alert]')].map((a) => a.innerText).join(' | ') || null, spinner: Boolean(document.querySelector('[role=status]')), main: (document.querySelector('main') || document.body).innerText.replace(/\s+/g, ' ').slice(0, 220) }))

log.failProfileOnly = await withRules('alice@example.com', 'local-demo-alice-1', (u) => (u.includes('/rest/v1/profiles') ? 'abort' : 'ok'), '/', 2500, async (page) => { await shot(page, 'before-fail-profile-request-wrong-currency', false); return text(page) })
log.failAllOffline = await withRules('alice@example.com', 'local-demo-alice-1', (u) => (u.includes('127.0.0.1:54321') ? 'abort' : 'ok'), '/', 2500, async (page) => { await shot(page, 'before-fail-offline-dashboard', false); return text(page) })
log.failServer500 = await withRules('alice@example.com', 'local-demo-alice-1', (u) => (u.includes('/rest/v1/invoices') ? '500' : 'ok'), '/invoices', 2500, text)
log.failHang = await withRules('alice@example.com', 'local-demo-alice-1', (u) => (u.includes('/rest/v1/invoices') ? 'hang' : 'ok'), '/', 20000, async (page) => { await shot(page, 'before-fail-server-hangs-20s', false); return text(page) })
{
  const ctx = await browser.createBrowserContext(); const p = await ctx.newPage(); await p.setViewport(DESKTOP)
  await p.setRequestInterception(true)
  p.on('request', (req) => (req.url().includes('get_public_invoice') ? req.abort('internetdisconnected') : req.continue()))
  await p.goto(`${base}/i/${aliceToken}`, { waitUntil: 'domcontentloaded' }); await sleep(2000)
  log.failPublicLinkOffline = await p.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 200))
  await shot(p, 'before-fail-public-link-offline', false)
  await ctx.close()
}
// save an invoice while offline: is the typed data kept?
log.failSaveOffline = await withRules('bob@example.com', 'local-demo-bob-1', (u) => (u.includes('/rpc/save_invoice') ? 'abort' : 'ok'), '/invoices/new', 2000, async (page) => {
  await page.select('select', await page.evaluate(() => document.querySelector('select').options[1].value))
  await page.type('input[aria-label=Description]', 'Offline test line'); await page.type('input[aria-label="Unit price"]', '100')
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('Save invoice')).click()); await sleep(1500)
  const t = await text(page)
  return { ...t, formKept: await page.evaluate(() => document.querySelector('input[aria-label=Description]')?.value) }
})

// ---------------------------------------------------------------- 3. double submit, script injection, currency switch (as Bob)
const bob = await session('bob@example.com', 'local-demo-bob-1', DESKTOP)
const bobTok = await bob.page.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((x) => x.includes('auth-token')))).access_token)
const api = (path, init = {}) => fetch(`${process.env.SB_URL}/rest/v1/${path}`, { ...init, headers: { apikey: process.env.SB_ANON, Authorization: `Bearer ${bobTok}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(init.headers || {}) } }).then((r) => r.json())
{
  await go(bob.page, '/clients')
  await bob.page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('New client')).click()); await sleep(300)
  await bob.page.type('[role=dialog] input', 'Double Click Test')
  const btn = await bob.page.evaluateHandle(() => [...document.querySelectorAll('[role=dialog] button')].find((b) => b.innerText.includes('Save client')))
  await btn.click({ clickCount: 2, delay: 30 }); await sleep(1500)
  const made = await api('clients?select=id&name=eq.Double%20Click%20Test')
  log.doubleClickClient = { clientsCreated: made.length }
  // same thing, but two submits fired in the same instant (Enter key auto-repeat / impatient script)
  await bob.page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('New client')).click()); await sleep(300)
  await bob.page.type('[role=dialog] input', 'Same Instant Test')
  await bob.page.evaluate(() => { const f = document.querySelector('[role=dialog] form'); f.requestSubmit(); f.requestSubmit() }); await sleep(1500)
  const made2 = await api('clients?select=id&name=eq.Same%20Instant%20Test')
  log.sameInstantSubmitClient = { clientsCreated: made2.length }
  await api('clients?name=in.(%22Double%20Click%20Test%22,%22Same%20Instant%20Test%22)', { method: 'DELETE' })
}
{
  // stored script injection attempt in every free-text field
  const evil = '<img src=x onerror="window.__xss=1"><script>window.__xss=1</script>'
  const [c] = await api('clients', { method: 'POST', body: JSON.stringify({ name: evil, company: evil, email: evil, address: evil }) })
  const invId = await fetch(`${process.env.SB_URL}/rest/v1/rpc/save_invoice`, { method: 'POST', headers: { apikey: process.env.SB_ANON, Authorization: `Bearer ${bobTok}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_id: null, p_invoice: { client_id: c.id, number: evil, issue_date: '2026-12-01', due_date: '2026-12-31', notes: evil }, p_items: [{ description: evil, quantity: 1, unit_price: 1 }] }) }).then((r) => r.json())
  const tok = crypto.randomUUID()
  await api(`invoices?id=eq.${invId}`, { method: 'PATCH', body: JSON.stringify({ share_token: tok }) })
  const seen = {}
  for (const [n, p] of [['clients', '/clients'], ['invoices', '/invoices'], ['detail', `/invoices/${invId}`], ['edit', `/invoices/${invId}/edit`], ['public', `/i/${tok}`], ['dashboard', '/']]) { await go(bob.page, p); seen[n] = await bob.page.evaluate(() => Boolean(window.__xss) || Boolean(document.querySelector('img[src="x"]'))) }
  log.scriptInjection = seen
  await api(`invoices?id=eq.${invId}`, { method: 'DELETE' }); await api(`clients?id=eq.${c.id}`, { method: 'DELETE' })
}
{
  // currency switch on an invoice that is already shared with a client
  const [inv] = await api('invoices?select=id,share_token,number&share_token=not.is.null&limit=1')
  const anonCtx = await browser.createBrowserContext(); const p = await anonCtx.newPage(); await p.setViewport({ width: 900, height: 900 })
  const total = async () => { await go(p, `/i/${inv.share_token}`); return p.evaluate(() => [...document.querySelectorAll('dd')].pop()?.innerText) }
  const before = await total(); await shot(p, 'before-currency-1-shared-invoice-usd', false)
  await go(bob.page, '/settings'); await bob.page.select('select', 'JPY')
  await bob.page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('Save changes')).click()); await sleep(1200)
  const afterJpy = await total(); await shot(p, 'before-currency-2-same-link-after-settings-change', false)
  await go(bob.page, '/'); await shot(bob.page, 'before-currency-3-dashboard-relabelled', false)
  await go(bob.page, '/settings'); await bob.page.select('select', 'USD')
  await bob.page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('Save changes')).click()); await sleep(1200)
  log.currencySwitch = { invoice: inv.number, publicTotalBefore: before, publicTotalAfterChangingSettingsToJPY: afterJpy, restoredTo: await total() }
  await anonCtx.close()
}
{
  // a paid invoice: can it still be edited and deleted from the UI?
  const [p] = await api('invoices?select=id,number&status=eq.paid&limit=1')
  await go(bob.page, `/invoices/${p.id}`)
  log.paidInvoiceActions = await bob.page.evaluate(() => [...document.querySelectorAll('main a, main button')].map((b) => (b.getAttribute('aria-label') || b.innerText).trim()).filter(Boolean).slice(0, 8))
}

fs.writeFileSync(`${outDir}/ui-probe.json`, JSON.stringify(log, null, 2))
await browser.close()
console.log('done', Object.keys(log).join(', '))
