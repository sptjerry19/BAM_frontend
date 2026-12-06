import { chromium } from 'playwright-core'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const web = process.env.G0_WEB_URL || 'http://127.0.0.1:15173'
const api = process.env.G0_API_URL || 'http://127.0.0.1:18080'
for (const value of [web, api]) {
  if (new URL(value).hostname !== '127.0.0.1') throw new Error('G0 only supports loopback fixtures, never a live site.')
}
const marker = await fetch(`${api}/__g0`).then(r => r.json())
if (marker.fixture !== 'g0' || marker.database !== 'synthetic-sqlite') throw new Error('G0 fixture marker missing; refusing to submit synthetic data.')
const output = fileURLToPath(new URL('../../reports/g0/', import.meta.url))
await mkdir(output, { recursive: true })
const report = { startedAt: new Date().toISOString(), fixture: marker, scope: 'Real UI and local API, synthetic SQLite data; external requests blocked, realtime/providers unverified.', results: [], requests4xx: [], serverErrors: [], pageErrors: [], layoutFindings: [], blockedExternalHosts: [] }
const launch = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
  ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
  : { channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' }
const browser = await chromium.launch({ headless: true, ...launch, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const blocked = new Set()
async function check(label, fn) {
  try { await fn(); report.results.push({ label, status: 'pass' }) }
  catch (e) { report.results.push({ label, status: 'fail', reason: e.message.split('\n').slice(0, 4).join(' ') }) }
}
async function bodyReady(page) {
  await page.locator('#app').waitFor()
  // Let API requests and Vue transitions settle; no networkidle because game/chat can poll.
  await page.waitForTimeout(500)
  const portfolio = page.locator('iframe.portfolio-exact-frame')
  if (await portfolio.count()) {
    await page.frameLocator('iframe.portfolio-exact-frame').locator('body').waitFor()
    if ((await page.frameLocator('iframe.portfolio-exact-frame').locator('body').innerText()).trim().length < 30) throw new Error('Portfolio iframe is blank.')
  } else if ((await page.locator('#app').innerText()).trim().length < 30) throw new Error('Application root is blank.')
}
async function visit(page, route, viewport, role) {
  await check(`${viewport}/${role} ${route}`, async () => {
    const before = report.serverErrors.length
    const errors = report.pageErrors.length
    await page.goto(web + route)
    await bodyReady(page)
    const actual = new URL(page.url()).pathname
    if (actual !== route) throw new Error(`Unexpected redirect to ${actual}`)
    if (report.serverErrors.length > before || report.pageErrors.length > errors) throw new Error('API 5xx or uncaught JavaScript error (see details).')
    const layout = await page.evaluate(() => ({ width: innerWidth, documentWidth: document.documentElement.scrollWidth, elements: [...document.querySelectorAll('body *')].filter(el => {const r=el.getBoundingClientRect();return r.right>innerWidth+1 && r.width>0}).slice(0,8).map(el=>({tag:el.tagName,className:typeof el.className==='string'?el.className:'',right:Math.round(el.getBoundingClientRect().right)})) }))
    if (layout.documentWidth > layout.width + 1) {
      report.layoutFindings.push({route,viewport,role,...layout})
      if (report.layoutFindings.length === 1) await page.screenshot({path:`${output}/mobile-overflow.png`})
      throw new Error(`Horizontal overflow: document ${layout.documentWidth}px > viewport ${layout.width}px.`)
    }
  })
}
try {
  for (const [size, viewport] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
    const context = await browser.newContext({ viewport, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh' })
    await context.route('**/*', async route => {
      const host = new URL(route.request().url()).hostname
      if (host && host !== '127.0.0.1' && host !== 'localhost') { blocked.add(host); await route.abort(); return }
      await route.continue()
    })
    const page = await context.newPage()
    page.on('pageerror', error => report.pageErrors.push({ viewport: size, route: new URL(page.url()).pathname, message: error.message }))
    page.on('response', response => {
      if (!response.url().startsWith(api + '/api')) return
      const row = { viewport: size, status: response.status(), method: response.request().method(), path: new URL(response.url()).pathname }
      if (row.status >= 500) report.serverErrors.push(row)
      else if (row.status >= 400) report.requests4xx.push(row)
    })
    await page.goto(web + '/login')
    await page.evaluate(() => { sessionStorage.setItem('jb_intro_seen', '1') })
    for (const route of ['/login', '/register', '/forgot-password', '/', '/courts', '/courts/1', '/shop', '/shop/1', '/favorites', '/news', '/news/1', '/rankings', '/athletes/1', '/users/1', '/top-products', '/portfolio', '/games', '/games/tour/studio', '/g0-does-not-exist']) {
      await visit(page, route, size, 'guest')
    }
    await check(`${size}/guest protected route guard`, async () => {
      await page.goto(web + '/messages')
      await page.waitForURL('**/login?**')
    })
    async function login(email, expected) {
      await page.goto(web + '/login')
      await page.locator('input[type=email]').fill(email)
      await page.locator('input[type=password]').fill('g0-fixture-password')
      await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
      await page.waitForURL(web + expected)
    }
    await check(`${size}/member UI login`, () => login('member@g0.example.test', '/courts'))
    await page.evaluate(() => {
      localStorage.setItem('jb_cart', JSON.stringify([{ productId: 1, qty: 1 }]))
      localStorage.setItem('jb_favorites', JSON.stringify([1]))
      sessionStorage.setItem('jb_checkout', JSON.stringify({ name: 'G0 Member', phone: '0900000000', email: 'member@g0.example.test', address: 'Địa chỉ giả lập G0', payment_method: 'cod' }))
      sessionStorage.setItem('jb_booking_draft', JSON.stringify({ court_id: 1, court_name: 'Sân kiểm thử G0', booking_date: '2027-01-06', price_per_hour: 100000, total_price: 100000, min_hours: 1, slots: [{ court_number: 1, start_time: '10:00', end_time: '11:00', hours: 1, total_price: 100000 }] }))
    })
    for (const route of ['/cart', '/checkout', '/checkout/confirm', '/courts/1/checkout', '/equipment', '/profile', '/messages', '/notifications', '/settings/account', '/favorites']) await visit(page, route, size, 'member')
    await check(`${size}/member admin guard`, async () => { await page.goto(web + '/admin/dashboard'); await page.waitForURL(web + '/') })
    await check(`${size}/game create room`, async () => {
      await page.goto(web + '/games')
      await page.getByRole('button', { name: 'Tạo phòng', exact: true }).click()
      await page.waitForURL('**/games/cr/**')
      await bodyReady(page)
      await page.screenshot({ path: `${output}/${size}-game.png` })
    })
    // Synthetic post only, through the real local API, for the public post detail route.
    await check(`${size}/social create (post detail checked separately)`, async () => {
      const post = await page.evaluate(async ({ api }) => {
        const response = await fetch(api + '/api/posts', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${localStorage.getItem('bm_token')}` }, body: JSON.stringify({ body: 'G0 fixture smoke — dữ liệu thử.', audience: 'public' }) })
        const result = await response.json()
        if (!response.ok) throw new Error(`Post failed (${response.status})`)
        return result.data
      }, { api })
      await visit(page, `/posts/${post.id}`, size, 'member')
    })
    await page.goto(web + '/profile')
    await bodyReady(page)
    await page.screenshot({ path: `${output}/${size}-profile.png` })
    await page.evaluate(() => { localStorage.removeItem('bm_token'); localStorage.removeItem('bm_user') })
    await check(`${size}/admin UI login`, () => login('admin@g0.example.test', '/admin/dashboard'))
    for (const route of ['/admin/dashboard', '/admin/courts', '/admin/products', '/admin/members', '/admin/news', '/admin/social-reports', '/admin/content-studio']) await visit(page, route, size, 'admin')
    await page.screenshot({ path: `${output}/${size}-content-studio.png` })
    await context.close()
  }
} catch (error) {
  report.results.push({label:'smoke harness setup/runtime',status:'fail',reason:error.message})
} finally {
  report.blockedExternalHosts = [...blocked].sort()
  report.finishedAt = new Date().toISOString()
  report.summary = { passed: report.results.filter(r => r.status === 'pass').length, failed: report.results.filter(r => r.status === 'fail').length, pageErrors: report.pageErrors.length, serverErrors: report.serverErrors.length }
  await writeFile(`${output}/browser-smoke.json`, JSON.stringify(report, null, 2))
  await browser.close()
}
console.log(JSON.stringify({ summary: report.summary, failures: report.results.filter(r => r.status === 'fail'), output }, null, 2))
if (report.summary.failed || report.pageErrors.length || report.serverErrors.length) process.exitCode = 1
