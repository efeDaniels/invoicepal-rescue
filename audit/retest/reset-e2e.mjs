import puppeteer from 'puppeteer-core'
const base = process.argv[2], shots = process.argv[3]
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' })
const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 800 })
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
const email = `e2e-reset-${Date.now()}@example.com`
// sign up through the UI
await page.goto(`${base}/signup`, { waitUntil: 'networkidle0' })
await page.type('input[type=email]', email); await page.type('input[type=password]', 'First-password-1'); await page.click('button[type=submit]')
await page.waitForFunction(() => location.pathname === '/', { timeout: 15000 })
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('Sign out')).click()); await page.waitForFunction(() => location.pathname === '/login')
const hasLink = await page.evaluate(() => Boolean([...document.querySelectorAll('a')].find((a) => a.innerText.includes('Forgot your password'))))
await page.screenshot({ path: `${shots}/after-login-with-forgot-link.png` })
await page.evaluate(() => [...document.querySelectorAll('a')].find((a) => a.innerText.includes('Forgot your password')).click()); await page.waitForFunction(() => location.pathname === '/forgot-password')
await page.type('input[type=email]', email); await page.click('button[type=submit]'); await page.waitForFunction(() => document.body.innerText.includes('Check your inbox'), { timeout: 10000 })
await page.screenshot({ path: `${shots}/after-forgot-password-sent.png` })
let link
for (let i = 0; i < 40 && !link; i++) { const s = await fetch(`http://127.0.0.1:54324/api/v1/search?query=${encodeURIComponent('to:' + email)}`).then((r) => r.json()); const id = s.messages?.[0]?.ID; if (id) { const m = await fetch(`http://127.0.0.1:54324/api/v1/message/${id}`).then((r) => r.json()); link = (m.HTML || m.Text).match(/https?:\/\/[^"'\s<>]+\/auth\/v1\/verify[^"'\s<>]+/)?.[0]?.replaceAll('&amp;', '&') } else await sleep(250) }
await page.goto(link, { waitUntil: 'networkidle0' }); await sleep(800)
const landed = await page.evaluate(() => ({ path: location.pathname, text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 120) }))
await page.screenshot({ path: `${shots}/after-reset-password-form.png` })
const inputs = await page.$$('input[type=password]'); await inputs[0].type('Second-password-2'); await inputs[1].type('Second-password-2'); await page.click('button[type=submit]')
await page.waitForFunction(() => location.pathname === '/', { timeout: 10000 })
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('Sign out')).click()); await page.waitForFunction(() => location.pathname === '/login')
await page.type('input[type=email]', email); await page.type('input[type=password]', 'Second-password-2'); await page.click('button[type=submit]')
await page.waitForFunction(() => location.pathname === '/', { timeout: 10000 })
// expired link page
const ctx = await browser.createBrowserContext(); const p2 = await ctx.newPage(); await p2.goto(`${base}/reset-password`, { waitUntil: 'networkidle0' })
const expired = await p2.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 80))
console.log(JSON.stringify({ hasLink, landed, loggedInWithNewPassword: true, expiredPage: expired, errors }, null, 1))
await browser.close()
