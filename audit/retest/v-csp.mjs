import puppeteer from 'puppeteer-core'
const [base, token] = process.argv.slice(2)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' })
const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 800 }); page.on('dialog', (d) => d.accept())
const violations = []; page.on('console', (m) => /Content Security Policy|Refused to/.test(m.text()) && violations.push(m.text().slice(0, 220)))
const resp = await page.goto(`${base}/login`, { waitUntil: 'networkidle0' }); const h = resp.headers()
await page.type('input[type=email]', 'alice@example.com'); await page.type('input[type=password]', 'local-demo-alice-1'); await page.click('button[type=submit]')
await page.waitForFunction(() => document.body.innerText.includes('Outstanding'), { timeout: 15000 })
const visited = []
for (const p of ['/', '/invoices', '/invoices/new', '/clients', '/settings', `/i/${token}`, '/forgot-password']) { await page.goto(`${base}${p}`, { waitUntil: 'networkidle0' }); await sleep(300); visited.push([p.startsWith('/i/') ? '/i/…' : p, (await page.evaluate(() => document.body.innerText.length)) > 50]) }
await page.goto(`${base}/invoices`, { waitUntil: 'networkidle0' }); await page.evaluate(() => document.querySelector('main a[href^="/invoices/"]:not([href$="/new"])').click()); await page.waitForNetworkIdle(); await sleep(300); visited.push(['invoice detail', true])
await page.goto(`${base}/clients`, { waitUntil: 'networkidle0' }); await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('New client')).click()); await sleep(300)
const pub = await (await browser.newPage()).goto(`${base}/i/${token}`)
// would an inline script be stopped?
const inlineRan = await page.evaluate(() => { const s = document.createElement('script'); s.textContent = 'window.__inline = 1'; document.head.appendChild(s); return Boolean(window.__inline) })
let framed = null; const fp = await browser.newPage(); await fp.setContent(`<iframe src="${base}/login" style="width:600px;height:400px"></iframe>`); await sleep(1500); framed = await fp.evaluate(() => { try { return document.querySelector('iframe').contentDocument === null ? 'blocked or cross-origin' : document.querySelector('iframe').contentDocument.body.innerText.length } catch { return 'blocked' } })
const frameChild = fp.frames()[1]; const frameText = frameChild ? await frameChild.evaluate(() => document.body.innerText.length).catch(() => 'blocked') : 'no frame'
console.log(JSON.stringify({ headersOnLogin: Object.fromEntries(['content-security-policy', 'x-frame-options', 'x-content-type-options', 'referrer-policy', 'permissions-policy'].map((k) => [k, h[k] ? (h[k].length > 60 ? h[k].slice(0, 60) + '…' : h[k]) : null])), robotsHeaderOnShareLink: pub.headers()['x-robots-tag'] ?? null, robotsHeaderOnLogin: h['x-robots-tag'] ?? null, screensRendered: visited, inlineScriptRan: inlineRan, textInsideFrameOnOtherSite: frameText, violationsWhileUsingTheApp: violations }, null, 1))
await browser.close()
