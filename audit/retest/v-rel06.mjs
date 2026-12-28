import puppeteer from 'puppeteer-core'
const base = process.argv[2], shots = process.argv[3]
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' })
const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 800 })
// Force a crash while rendering: make the public-invoice response a shape the screen cannot draw.
await page.setRequestInterception(true)
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
page.on('request', (r) => {
  if (!r.url().includes('get_public_invoice')) return r.continue()
  if (r.method() === 'OPTIONS') return r.respond({ status: 204, headers: cors })
  r.respond({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ number: 'X', status: 'sent', items: 'not-a-list', client: {}, tax_rate: 0 }) })
})
await page.goto(`${base}/i/00000000-0000-4000-8000-000000000000`, { waitUntil: 'networkidle0' })
await new Promise((r) => setTimeout(r, 500))
console.log(JSON.stringify({ text: await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 160)), blank: await page.evaluate(() => document.body.innerText.trim() === '') }))
await page.screenshot({ path: `${shots}/after-crash-error-boundary.png` })
await browser.close()
