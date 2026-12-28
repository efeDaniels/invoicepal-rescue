import puppeteer from 'puppeteer-core'
const base = process.argv[2], shots = process.argv[3], token = process.argv[4]
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' })
const out = {}
async function run(name, mode, path, match, maxS, shot) {
  const ctx = await browser.createBrowserContext(); const page = await ctx.newPage(); await page.setViewport({ width: 1280, height: 800 })
  if (path.startsWith('/i/') === false) {
    await page.goto(`${base}/login`, { waitUntil: 'networkidle0' })
    await page.type('input[type=email]', 'alice@example.com'); await page.type('input[type=password]', 'local-demo-alice-1'); await page.click('button[type=submit]')
    await page.waitForFunction(() => document.body.innerText.includes('Outstanding'), { timeout: 15000 })
  }
  let block = true
  await page.setRequestInterception(true)
  page.on('request', (r) => { if (block && match(r.url())) { if (mode === 'abort') r.abort('internetdisconnected') /* hang: never answer */ } else r.continue() })
  const t0 = Date.now(); await page.goto(`${base}${path}`, { waitUntil: 'domcontentloaded' })
  let state, at = null, zeros = false
  for (let i = 0; i < maxS * 2; i++) { await sleep(500); state = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ')); if (/[$€]0\.00/.test(state)) zeros = true; if (state.includes('could not load')) { at = ((Date.now() - t0) / 1000).toFixed(1); break } }
  if (shot) await page.screenshot({ path: `${shots}/${shot}.png` })
  const message = state.match(/We could not load this (.*?) Try again/)?.[1]
  block = false
  let recovered = false
  if (at) { await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('Try again')).click()); await sleep(2500); recovered = await page.evaluate(() => !document.body.innerText.includes('could not load')) }
  out[name] = { secondsUntilMessage: at, message, zeroTotalsShown: zeros, rawErrorShown: /TypeError|fetch/.test(state), recoveredAfterRetry: recovered }
  await ctx.close()
}
const rest = (u) => u.includes('127.0.0.1:54321/rest')
await run('invoicesOnlyOffline', 'abort', '/invoices', (u) => u.includes('/rest/v1/invoices'), 40, 'after-fail-offline-invoices')
await run('publicLinkHangs', 'hang', `/i/${token}`, (u) => u.includes('get_public_invoice'), 40)
await run('dashboardServerHangs', 'hang', '/', (u) => u.includes('dashboard_stats') || u.includes('/rest/v1/invoices'), 90, 'after-fail-server-hangs')
console.log(JSON.stringify(out, null, 1))
await browser.close()
