import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const web = 'http://127.0.0.1:15173'
const api = 'http://127.0.0.1:18080'
const mail = 'http://127.0.0.1:18025'
assert.equal((await fetch(`${api}/__g1`).then(r => r.json())).fixture, 'g1')
const output = fileURLToPath(new URL('../../reports/g1/', import.meta.url))
await mkdir(output, { recursive: true })
const report = { scope: 'Synthetic local SQLite + real SMTP to isolated Mailpit; desktop/mobile Chromium', startedAt: new Date().toISOString(), results: [], pageErrors: [] }
const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : { channel: 'chrome' }) })
async function request(path, body, token, method = 'POST') {
  const response = await fetch(`${api}/api${path}`, { method, headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) })
  return { status: response.status, body: await response.json(), retryAfter: response.headers.get('Retry-After') }
}
async function check(label, run) {
  try { await run(); report.results.push({ label, status: 'pass' }) }
  catch (error) { report.results.push({ label, status: 'fail', reason: error.message.split('\n').slice(0, 2).join(' ').replace(/https?:\/\/\S+/g, '[URL redacted]') }) }
  console.log(`${report.results.at(-1).status}: ${label}`)
}
async function login(page, email, password) {
  await page.goto(`${web}/login`)
  await page.locator('input[type=email]').fill(email)
  await page.locator('input[type=password]').fill(password)
  await page.locator('button[type=submit]').click()
  await page.waitForURL('**/courts')
}
async function noOverflow(page) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true)
}
try {
  for (const [size, viewport] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
    const email = `g1-${size}-${Date.now()}+reset@example.test`
    const registered = await request('/register', { name: `G1 ${size}`, email, password: 'initial-password', password_confirmation: 'initial-password' })
    assert.equal(registered.status, 201)
    const oldToken = registered.body.data.access_token
    const second = await request('/login', { email, password: 'initial-password' })
    assert.equal(second.status, 200)
    const context = await browser.newContext({ viewport, locale: 'vi-VN' })
    await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort())
    const page = await context.newPage()
    page.on('pageerror', () => report.pageErrors.push(`${size}: uncaught JavaScript error`))
    page.on('console', message => {
      if (/token=/.test(message.text())) report.pageErrors.push(`${size}: credential leaked in browser console`)
    })
    let link
    await check(`${size}: forgot form sends email and shows neutral status`, async () => {
      await page.goto(`${web}/forgot-password`)
      await page.locator('input[type=email]').fill(email)
      const responsePromise = page.waitForResponse(r => r.url() === `${api}/api/forgot-password` && r.request().method() === 'POST')
      await page.getByRole('button', { name: 'Gửi liên kết khôi phục' }).click()
      const response = await responsePromise
      assert.equal(response.status(), 200)
      assert.equal((await response.json()).data, null)
      await page.getByRole('status').filter({ hasText: 'Nếu email đã đăng ký' }).waitFor()
      assert.equal(await page.locator('input[type=password]').count(), 0)
      await noOverflow(page)
      await page.screenshot({ path: `${output}/${size}-forgot.png`, fullPage: true })
    })
    await check(`${size}: SMTP email contains trusted link with fragment credentials`, async () => {
      const messages = await fetch(`${mail}/api/v1/messages`).then(r => r.json())
      const message = messages.messages.find(m => m.To.some(to => to.Address === email))
      assert.ok(message)
      const detail = await fetch(`${mail}/api/v1/message/${message.ID}`).then(r => r.json())
      link = detail.HTML.match(/href="(http:\/\/127\.0\.0\.1:15173\/reset-password#[^"]+)"/)?.[1]?.replaceAll('&amp;', '&')
      assert.ok(link)
      assert.equal(new URL(link).search, '')
      assert.equal(new URLSearchParams(new URL(link).hash.slice(1)).get('email'), email)
    })
    const credentialURLs = []
    page.on('request', req => { if (/token=|email=/.test(req.url())) credentialURLs.push(true) })
    await check(`${size}: reset strips fragment, preserves plus email and rejects mismatch`, async () => {
      assert.ok(link)
      await page.goto(link)
      await page.waitForURL(`${web}/reset-password`)
      await page.getByText(email, { exact: true }).waitFor()
      assert.equal(await page.locator('input[type=password]').count(), 2)
      await page.locator('input[type=password]').nth(0).fill('recovered-password')
      await page.locator('input[type=password]').nth(1).fill('mismatch')
      await page.locator('button[type=submit]').click()
      await page.getByRole('alert').filter({ hasText: 'không khớp' }).waitFor()
      await noOverflow(page)
      await page.screenshot({ path: `${output}/${size}-reset.png`, fullPage: true })
      assert.equal(credentialURLs.length, 0)
      assert.equal(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }).includes('token=')), false)
    })
    await check(`${size}: successful reset returns to login and clears browser session`, async () => {
      await page.locator('input[type=password]').nth(1).fill('recovered-password')
      await page.locator('button[type=submit]').click()
      await page.waitForURL('**/login?reason=password-reset')
      await page.getByRole('status').filter({ hasText: 'Mật khẩu đã được cập nhật' }).waitFor()
      assert.equal(await page.evaluate(() => localStorage.getItem('bm_token')), null)
    })
    await check(`${size}: both previous sessions lose me/refresh/order access`, async () => {
      for (const token of [oldToken, second.body.data.access_token]) {
        assert.equal((await request('/me', null, token, 'GET')).status, 401)
        assert.equal((await request('/refresh', {}, token)).status, 401)
        assert.equal((await request('/orders', {}, token)).status, 401)
      }
    })
    let currentToken
    await check(`${size}: recovered password logs in; settings change signs out`, async () => {
      await login(page, email, 'recovered-password')
      currentToken = await page.evaluate(() => localStorage.getItem('bm_token'))
      assert.ok(currentToken)
      await page.goto(`${web}/settings/account`)
      await page.getByLabel('Mật khẩu hiện tại', { exact: true }).fill('recovered-password')
      await page.getByLabel('Mật khẩu mới', { exact: true }).fill('final-password')
      await page.getByLabel('Xác nhận mật khẩu mới', { exact: true }).fill('final-password')
      await noOverflow(page)
      await page.screenshot({ path: `${output}/${size}-settings.png`, fullPage: true })
      await page.getByRole('button', { name: 'Lưu thay đổi' }).click()
      await page.waitForURL('**/login?reason=password-changed')
      assert.equal(await page.evaluate(() => localStorage.getItem('bm_token')), null)
      assert.equal((await request('/me', null, currentToken, 'GET')).status, 401)
    })
    await check(`${size}: new password works after change`, async () => { await login(page, email, 'final-password') })
    await context.close()
    const anonymous = await browser.newContext({ viewport })
    await anonymous.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort())
    const guest = await anonymous.newPage()
    await check(`${size}: missing link offers recovery`, async () => {
      await guest.goto(`${web}/reset-password`)
      await guest.getByRole('alert').filter({ hasText: 'Liên kết không đầy đủ' }).waitFor()
      assert.equal(await guest.locator('input[type=password]').count(), 0)
      await noOverflow(guest)
    })
    await check(`${size}: reused link is refused visibly`, async () => {
      assert.ok(link)
      await guest.goto(link)
      await guest.locator('input[type=password]').nth(0).fill('different-password')
      await guest.locator('input[type=password]').nth(1).fill('different-password')
      await guest.locator('button[type=submit]').click()
      await guest.getByRole('alert').waitFor()
      assert.equal(new URL(guest.url()).pathname, '/reset-password')
    })
    await anonymous.close()
  }
  await check('unknown and known emails return identical neutral JSON', async () => {
    const known = await request('/forgot-password', { email: 'member@g0.example.test' })
    const unknown = await request('/forgot-password', { email: 'missing-g1@example.test' })
    assert.equal(known.status, 200); assert.equal(unknown.status, 200)
    assert.deepEqual(known.body, unknown.body)
  })
  await check('real HTTP rate limiter returns 429 and Retry-After', async () => {
    for (let i = 0; i < 3; i++) assert.equal((await request('/forgot-password', { email: 'g1-rate@example.test' })).status, 200)
    const blocked = await request('/forgot-password', { email: 'G1-RATE@example.test' })
    assert.equal(blocked.status, 429); assert.ok(Number(blocked.retryAfter) > 0)
  })
} finally {
  await browser.close()
  report.finishedAt = new Date().toISOString()
  report.passed = report.results.filter(r => r.status === 'pass').length
  report.failed = report.results.filter(r => r.status === 'fail').length
  await writeFile(`${output}/security-smoke.json`, JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report, null, 2))
  if (report.failed || report.pageErrors.length) process.exitCode = 1
}
