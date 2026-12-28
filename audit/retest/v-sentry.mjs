import puppeteer from 'puppeteer-core'
const base = process.argv[2], uuid = '11111111-2222-4333-8444-555555555555'
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' })
const page = await browser.newPage(); const sent = []
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
await page.setRequestInterception(true)
page.on('request', (r) => {
  if (r.url().includes('sentry.io')) { if (r.method() === 'POST') sent.push(r.postData() || ''); return r.respond({ status: 200, headers: cors, body: '{}' }) } // never leaves this machine
  if (!r.url().includes('get_public_invoice')) return r.continue()
  if (r.method() === 'OPTIONS') return r.respond({ status: 204, headers: cors })
  r.respond({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ number: 'X', status: 'sent', items: 'not-a-list', client: {}, tax_rate: 0 }) })
})
await page.goto(`${base}/i/${uuid}`, { waitUntil: 'networkidle0' }); await new Promise((r) => setTimeout(r, 2500))
const all = sent.join('\n')
console.log(JSON.stringify({ screen: await page.evaluate(() => document.body.innerText.slice(0, 20)), reportsSent: sent.length, containsAnException: /"exception"/.test(all), containsShareToken: all.includes(uuid), containsPlaceholder: all.includes('[share-token]'), bytes: all.length }))
await browser.close()
