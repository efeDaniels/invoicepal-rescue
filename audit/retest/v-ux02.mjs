import puppeteer from 'puppeteer-core'
const base = process.argv[2]
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' })
const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 800 })
await page.goto(`${base}/login`, { waitUntil: 'networkidle0' })
const loginMain = await page.evaluate(() => document.querySelectorAll('main').length)
await page.type('input[type=email]', 'alice@example.com'); await page.type('input[type=password]', 'local-demo-alice-1'); await page.click('button[type=submit]')
await page.waitForFunction(() => location.pathname === '/', { timeout: 15000 }); await page.waitForNetworkIdle()
await page.goto(`${base}/clients`, { waitUntil: 'networkidle0' })
await page.keyboard.press('Tab')
const firstTab = await page.evaluate(() => document.activeElement.innerText)
// open the dialog with the keyboard: focus the button and press Enter
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('New client')).focus())
await page.keyboard.press('Enter'); await new Promise((r) => setTimeout(r, 300))
const trail = []
for (let i = 0; i < 14; i++) { await page.keyboard.press('Tab'); trail.push(await page.evaluate(() => Boolean(document.activeElement.closest('[role=dialog]')))) }
for (let i = 0; i < 3; i++) { await page.keyboard.down('Shift'); await page.keyboard.press('Tab'); await page.keyboard.up('Shift'); trail.push(await page.evaluate(() => Boolean(document.activeElement.closest('[role=dialog]')))) }
await page.keyboard.press('Escape'); await new Promise((r) => setTimeout(r, 200))
const after = await page.evaluate(() => document.activeElement.innerText.trim())
console.log(JSON.stringify({ mainLandmarksOnLogin: loginMain, firstTabStop: firstTab, tabPresses: trail.length, focusLeftDialog: trail.includes(false), focusAfterEscape: after }))
await browser.close()
