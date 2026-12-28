// Follow-up browser probe: how long until a failed load tells the user anything?
// Also: cost of loading a heavy account, and a realistic one-cent rounding example on screen.
// Usage: node ui2.mjs <baseUrl> <outDir> <malloryEmail>
import fs from 'node:fs'
import puppeteer from 'puppeteer-core'
const [base, outDir, malloryEmail] = process.argv.slice(2)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' })
const log = {}
async function session(email, password) {
  const ctx = await browser.createBrowserContext(); const page = await ctx.newPage(); await page.setViewport({ width: 1280, height: 800 })
  await page.goto(`${base}/login`, { waitUntil: 'networkidle0' })
  await page.type('input[type=email]', email); await page.type('input[type=password]', password); await page.click('button[type=submit]')
  await page.waitForFunction(() => location.pathname === '/', { timeout: 15000 })
  return { ctx, page }
}
async function timeline(name, rule, path, maxS, shotName) {
  const s = await session('alice@example.com', 'local-demo-alice-1'); await s.page.waitForNetworkIdle()
  let attempts = 0
  await s.page.setRequestInterception(true)
  s.page.on('request', (req) => { const act = rule(req.url()); if (act !== 'ok') attempts++; if (act === 'abort') req.abort('internetdisconnected'); else if (act === '500') req.respond({ status: 500, contentType: 'application/json', body: '{"message":"Internal Server Error"}' }); else req.continue() })
  const t0 = Date.now()
  await s.page.goto(`${base}${path}`, { waitUntil: 'domcontentloaded' })
  let state, firstMessageAt = null
  for (let i = 0; i < maxS; i++) {
    await sleep(1000)
    state = await s.page.evaluate(() => ({ alert: [...document.querySelectorAll('[role=alert]')].map((a) => a.innerText).join(' | ') || null, spinner: Boolean(document.querySelector('[role=status]')), main: (document.querySelector('main') || document.body).innerText.replace(/\s+/g, ' ').slice(0, 160) }))
    if (state.alert && firstMessageAt === null) { firstMessageAt = Math.round((Date.now() - t0) / 1000); break }
  }
  if (shotName) await s.page.screenshot({ path: `${outDir}/screenshots/${shotName}.png` })
  log[name] = { secondsUntilAnyMessage: firstMessageAt, waitedSeconds: Math.round((Date.now() - t0) / 1000), requestAttempts: attempts, final: state }
  await s.ctx.close()
}
await timeline('offlineDashboard', (u) => (u.includes('127.0.0.1:54321') ? 'abort' : 'ok'), '/', 45, 'before-fail-offline-final-state')
await timeline('server500Invoices', (u) => (u.includes('/rest/v1/invoices') ? '500' : 'ok'), '/invoices', 45, 'before-fail-server-error-final-state')
await timeline('profileFails', (u) => (u.includes('/rest/v1/profiles') ? 'abort' : 'ok'), '/', 45, 'before-fail-profile-final-state')

// heavy account: what does opening the dashboard download?
{
  const s = await session(malloryEmail, 'local-demo-mallory-1')
  await s.page.waitForNetworkIdle({ timeout: 120000 }).catch(() => {})
  const client = await s.page.createCDPSession(); await client.send('Network.enable')
  const sizes = {}
  client.on('Network.loadingFinished', (e) => { sizes[e.requestId] = e.encodedDataLength })
  const urls = {}
  client.on('Network.requestWillBeSent', (e) => { urls[e.requestId] = e.request.url })
  const t0 = Date.now()
  await s.page.goto(`${base}/`, { waitUntil: 'networkidle0', timeout: 180000 })
  const api = Object.entries(sizes).filter(([id]) => urls[id]?.includes('/rest/v1/invoices')).map(([id, n]) => ({ url: decodeURIComponent(urls[id].split('/rest/v1/')[1]).slice(0, 90), kB: Math.round(n / 1024) }))
  log.heavyAccountDashboard = { seconds: ((Date.now() - t0) / 1000).toFixed(1), invoiceRequests: api, totalPaidShown: await s.page.evaluate(() => [...document.querySelectorAll('main p')].map((p) => p.innerText).filter((t) => /\d/.test(t)).slice(0, 8)) }
  await s.page.screenshot({ path: `${outDir}/screenshots/before-row-cap-dashboard-1014-invoices.png` })
  await s.ctx.close()
}
// one-cent example typed into the real editor
{
  const s = await session('bob@example.com', 'local-demo-bob-1'); await s.page.waitForNetworkIdle()
  await s.page.goto(`${base}/invoices/new`, { waitUntil: 'networkidle0' })
  await s.page.click('input[aria-label=Quantity]', { clickCount: 3 }); await s.page.type('input[aria-label=Quantity]', process.env.EX_QTY)
  await s.page.type('input[aria-label=Description]', 'Consulting (hours)'); await s.page.type('input[aria-label="Unit price"]', process.env.EX_PRICE)
  await sleep(300)
  log.roundingOnScreen = { quantity: process.env.EX_QTY, price: process.env.EX_PRICE, exact: process.env.EX_EXACT, shown: await s.page.evaluate(() => [...document.querySelectorAll('form span.tabular-nums')].map((e) => e.innerText)) }
  await s.page.screenshot({ path: `${outDir}/screenshots/before-rounding-one-cent-short.png` })
  await s.ctx.close()
}
fs.writeFileSync(`${outDir}/ui-probe-2.json`, JSON.stringify(log, null, 2))
console.log(JSON.stringify(log, null, 1))
await browser.close()
