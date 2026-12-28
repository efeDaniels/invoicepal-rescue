// Lighthouse runner: 3 runs per page per form factor, median reported.
// Usage: node lh.mjs <baseUrl> <outDir> <shareToken> <email> <password>
import fs from 'node:fs'
import puppeteer from 'puppeteer-core'
import lighthouse, { desktopConfig } from 'lighthouse'

const [base, outDir, token, email, password] = process.argv.slice(2)
fs.mkdirSync(outDir, { recursive: true })
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--remote-debugging-port=9333', '--no-first-run'],
})
// log in once so the dashboard can be measured
const page = await browser.newPage()
await page.goto(`${base}/login`, { waitUntil: 'networkidle0' })
await page.type('input[type=email]', email)
await page.type('input[type=password]', password)
await page.click('button[type=submit]')
await page.waitForFunction(() => document.body.innerText.includes('Dashboard'), { timeout: 15000 })
await page.close()

const pages = [
  ['dashboard', `${base}/`],
  ['invoices', `${base}/invoices`],
  ['public-invoice', `${base}/i/${token}`],
]
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]
const rows = []
async function runSet(name, url, form) {
  const runs = []
  for (let i = 0; i < 3; i++) {
    const r = await lighthouse(url, { port: 9333, output: 'json', logLevel: 'error' }, form === 'desktop' ? desktopConfig : undefined)
    runs.push(r.lhr)
    if (i === 0) fs.writeFileSync(`${outDir}/${name}-${form}.json`, JSON.stringify(r.lhr))
  }
  const cat = (k) => Math.round(median(runs.map((l) => (l.categories[k]?.score ?? 0) * 100)))
  const num = (k) => median(runs.map((l) => l.audits[k]?.numericValue ?? 0))
  const row = {
    page: name, form,
    performance: cat('performance'), accessibility: cat('accessibility'), bestPractices: cat('best-practices'), seo: cat('seo'),
    fcp_ms: Math.round(num('first-contentful-paint')), lcp_ms: Math.round(num('largest-contentful-paint')),
    tbt_ms: Math.round(num('total-blocking-time')), cls: Number(num('cumulative-layout-shift').toFixed(3)),
    transfer_kb: Math.round(num('total-byte-weight') / 1024),
    requests: runs[0].audits['network-requests']?.details?.items?.length,
    finalUrl: runs[0].finalDisplayedUrl,
    failedA11y: Object.values(runs[0].audits).filter((a) => runs[0].categories.accessibility.auditRefs.some((r) => r.id === a.id) && a.score === 0).map((a) => a.id),
    failedBP: Object.values(runs[0].audits).filter((a) => runs[0].categories['best-practices'].auditRefs.some((r) => r.id === a.id) && a.score === 0).map((a) => a.id),
    failedSEO: Object.values(runs[0].audits).filter((a) => runs[0].categories.seo.auditRefs.some((r) => r.id === a.id) && a.score === 0).map((a) => a.id),
  }
  rows.push(row)
  console.log(JSON.stringify(row))
}
for (const [name, url] of pages) for (const form of ['desktop', 'mobile']) await runSet(name, url, form)

// The login page has to be measured signed out: sign out, then measure.
const p2 = await browser.newPage()
await p2.goto(`${base}/`, { waitUntil: 'networkidle0' })
await p2.evaluate(() => localStorage.clear())
await p2.close()
for (const form of ['desktop', 'mobile']) await runSet('login', `${base}/login`, form)

fs.writeFileSync(`${outDir}/summary.json`, JSON.stringify(rows, null, 2))
await browser.close()
