import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const web = 'http://127.0.0.1:15173'
const api = 'http://127.0.0.1:18080'
const marker = await fetch(`${api}/__g0`).then(r => r.json())
assert.equal(marker.fixture, 'g0')
assert.equal(marker.database, 'synthetic-sqlite')
const output = fileURLToPath(new URL('../../reports/g0/', import.meta.url))
await mkdir(output, { recursive: true })
const report = { startedAt: new Date().toISOString(), scope: 'Responsive controls and local scrolling on synthetic G0 fixture', results: [], pageErrors: [], apiErrors: [], failedRequests: [] }
let activePage
const browser = await chromium.launch({ headless: true,
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : { channel: 'chrome' }),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
async function check(label, run) {
  try { await run(); report.results.push({ label, status: 'pass' }) }
  catch (error) {
    const details = activePage && !activePage.isClosed() ? {
      path: new URL(activePage.url()).pathname,
      body: (await activePage.locator('body').innerText()).slice(0, 1000),
    } : {}
    report.results.push({ label, status: 'fail', reason: error.message, ...details })
    if (activePage && !activePage.isClosed()) await activePage.screenshot({ path: `${output}/layout-failure-${report.results.length}.png` })
  }
}
async function fits(page) {
  const dimensions = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }))
  assert.ok(dimensions.document <= dimensions.viewport + 1, JSON.stringify(dimensions))
}
async function headerFits(page) {
  await fits(page)
  for (const control of await page.locator('.top-nav button:visible, .top-nav a:visible').all()) {
    // Desktop navigation is a scrollable list; validate its container and the
    // fixed controls, not links intentionally outside its current scroll position.
    if (await control.evaluate(el => !!el.closest('nav'))) continue
    const box = await control.boundingBox()
    assert.ok(box && box.x >= 0 && box.x + box.width <= page.viewportSize().width + 1, 'Header control is clipped')
  }
}
async function scrollToLastColumn(region) {
  await region.scrollIntoViewIfNeeded()
  const dimensions = await region.evaluate(el => ({ client: el.clientWidth, scroll: el.scrollWidth }))
  if (dimensions.scroll > dimensions.client) {
    await region.focus()
    await region.press('ArrowRight')
    await region.page().waitForTimeout(250)
    assert.ok(await region.evaluate(el => el.scrollLeft > 0), 'Keyboard cannot scroll the region')
    await region.evaluate(el => { el.scrollLeft = el.scrollWidth })
    assert.ok(await region.evaluate(el => el.scrollLeft + el.clientWidth >= el.scrollWidth - 1), 'Last column is unreachable')
  }
}
try {
  for (const width of [320, 360, 390, 768, 1024, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh', reducedMotion: 'reduce' })
    await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort())
    await context.addInitScript(() => sessionStorage.setItem('jb_intro_seen', '1'))
    const page = await context.newPage()
    activePage = page
    page.on('pageerror', error => report.pageErrors.push({ width, message: error.message }))
    page.on('response', response => {
      if (response.url().startsWith(api + '/api') && response.status() >= 400) report.apiErrors.push({ width, status: response.status(), path: new URL(response.url()).pathname })
    })
    page.on('requestfailed', request => {
      if (request.url().startsWith(api + '/api')) report.failedRequests.push({ width, path: new URL(request.url()).pathname, failure: request.failure()?.errorText })
    })
    await check(`${width}px guest header + controls`, async () => {
      await page.goto(web + '/shop')
      await page.waitForSelector('.top-nav')
      await headerFits(page)
      if (width < 768) {
        await page.getByRole('button', { name: 'Mở menu', exact: true }).click()
        const drawer = page.locator('aside.fixed')
        await drawer.getByRole('button', { name: 'EN', exact: true }).click()
        assert.equal(await page.locator('html').getAttribute('lang'), 'en')
        await drawer.getByRole('button', { name: 'VI', exact: true }).click()
        assert.equal(await page.locator('html').getAttribute('lang'), 'vi')
        const before = await page.locator('html').getAttribute('class')
        await drawer.locator('.theme-toggle').click()
        await page.waitForTimeout(400)
        assert.notEqual(await page.locator('html').getAttribute('class'), before)
        await drawer.getByRole('button', { name: 'Đóng menu', exact: true }).click()
        await drawer.waitFor({ state: 'detached' })
        await headerFits(page)
      }
    })
    await check(`${width}px rankings: both tabs + final column`, async () => {
      await page.goto(web + '/rankings')
      const region = page.getByRole('region', { name: 'Bảng xếp hạng chi tiết' })
      await region.waitFor()
      for (const tab of ['Vận động viên', 'Thành viên']) {
        await page.getByRole('tab', { name: tab, exact: true }).click()
        await scrollToLastColumn(region)
        await fits(page)
      }
      if (width === 390) await page.screenshot({ path: `${output}/mobile-rankings-fixed.png` })
    })
    await check(`${width}px asset studio: both scroll regions + all houses`, async () => {
      await page.goto(web + '/games/tour/studio')
      assert.equal(await page.locator('.house-cell').count(), 16)
      for (const name of ['Sân nhà theo màu và cấp', 'Danh sách glTF clips']) {
        const region = page.getByRole('region', { name, exact: true })
        await scrollToLastColumn(region)
        await fits(page)
      }
      if (width === 390) await page.screenshot({ path: `${output}/mobile-studio-fixed.png` })
    })
    await check(`${width}px member header + populated cart`, async () => {
      await page.goto(web + '/login')
      await page.locator('input[type=email]').fill('member@g0.example.test')
      await page.locator('input[type=password]').fill('g0-fixture-password')
      await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
      await page.waitForURL(web + '/courts')
      await page.evaluate(() => { localStorage.setItem('jb_cart', JSON.stringify([{ productId: 1, qty: 99 }])); localStorage.setItem('jb_favorites', JSON.stringify([1])) })
      await page.goto(web + '/profile')
      await page.waitForSelector('.top-nav')
      await headerFits(page)
      if (width === 390) await page.screenshot({ path: `${output}/mobile-header-fixed.png` })
    })
    await context.close()
  }
} catch (error) {
  report.results.push({ label: 'Regression harness runtime', status: 'fail', reason: error.message })
} finally {
  report.finishedAt = new Date().toISOString()
  report.summary = { passed: report.results.filter(r => r.status === 'pass').length, failed: report.results.filter(r => r.status === 'fail').length, pageErrors: report.pageErrors.length, apiErrors: report.apiErrors.length }
  await writeFile(`${output}/layout-regression.json`, JSON.stringify(report, null, 2))
  await browser.close()
}
console.log(JSON.stringify(report, null, 2))
if (report.summary.failed || report.pageErrors.length || report.apiErrors.length) process.exitCode = 1
