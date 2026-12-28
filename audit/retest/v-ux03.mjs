import puppeteer from 'puppeteer-core'
const [base, token] = process.argv.slice(2)
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' })
const out = {}
for (const [form, viewport] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 375, height: 812, isMobile: true, hasTouch: true }]]) {
  const ctx = await browser.createBrowserContext(); const page = await ctx.newPage(); await page.setViewport(viewport)
  const measure = async (name) => { await new Promise((r) => setTimeout(r, 300)); const small = await page.evaluate(() => [...document.querySelectorAll('a, button, input, select, textarea')].map((el) => ({ el, r: el.getBoundingClientRect() })).filter(({ el, r }) => r.width > 0 && r.height > 0 && (r.height < 24 || r.width < 24) && !el.classList.contains('sr-only')).map(({ el, r }) => `${el.tagName.toLowerCase()} "${(el.innerText || el.getAttribute('aria-label') || el.type || '').trim().slice(0, 20)}" ${Math.round(r.width)}x${Math.round(r.height)}`)); const scroll = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth); if (small.length || scroll) out[`${name}-${form}`] = { small, horizontalScroll: scroll } }
  for (const p of ['/login', '/signup', '/forgot-password', `/i/${token}`]) { await page.goto(`${base}${p}`, { waitUntil: 'networkidle0' }); await measure(p.startsWith('/i/') ? 'public' : p.slice(1)) }
  await page.goto(`${base}/login`, { waitUntil: 'networkidle0' })
  await page.type('input[type=email]', 'alice@example.com'); await page.type('input[type=password]', 'local-demo-alice-1'); await page.click('button[type=submit]')
  await page.waitForFunction(() => location.pathname === '/', { timeout: 15000 }); await page.waitForNetworkIdle(); await measure('dashboard')
  for (const p of ['/invoices', '/clients', '/settings', '/invoices/new']) { await page.goto(`${base}${p}`, { waitUntil: 'networkidle0' }); await measure(p.slice(1)) }
  await page.goto(`${base}/invoices`, { waitUntil: 'networkidle0' }); await page.evaluate(() => document.querySelector('main a[href^="/invoices/"]:not([href$="/new"])').click()); await page.waitForNetworkIdle(); await measure('invoice-detail')
  await ctx.close()
}
console.log(JSON.stringify(out, null, 1))
await browser.close()
