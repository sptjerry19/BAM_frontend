import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { captureEvidence } from './evidence-screenshot.mjs'

const web = process.env.G6_WEB_URL || 'http://127.0.0.1:15175'
assert.equal(new URL(web).hostname, '127.0.0.1')
const baseline = 'http://127.0.0.1:15176'
const api = 'http://127.0.0.1:18085'
const output = resolve(process.env.G6_REPORTS || '../reports/g6')
await mkdir(output, { recursive: true })
assert.equal((await fetch(api + '/__g5').then(r => r.json())).database, 'synthetic-sqlite')
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE, headless: true })
const report = { cases: [], errors: [], performance: {} }

async function context(width) {
  const c = await browser.newContext({ viewport: { width, height: width < 500 ? 844 : 970 }, locale: 'vi-VN',
    reducedMotion: 'reduce', timezoneId: 'Asia/Ho_Chi_Minh', serviceWorkers: 'block' })
  await c.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort())
  return c
}
async function page(c) {
  const p = await c.newPage()
  p.setDefaultTimeout(15000)
  p.on('pageerror', error => report.errors.push(error.message))
  return p
}
async function request(path, { token, method = 'GET', data } = {}) {
  const response = await fetch(api + '/api' + path, { method, headers: { Accept: 'application/json',
    'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: data ? JSON.stringify(data) : undefined })
  const result = await response.json()
  assert.ok(response.ok, method + ' ' + path + ': ' + result.message)
  return result.data
}
async function identity(name) {
  return request('/login', { method: 'POST', data: { email: name + '@g0.example.test', password: 'g0-fixture-password' } })
}
async function session(p, name, destination) {
  await p.goto(web + '/login' + (destination ? '?redirect=' + encodeURIComponent(destination) : ''))
  await p.locator('input[type=email]').fill(name + '@g0.example.test')
  await p.locator('input[type=password]').fill('g0-fixture-password')
  await p.locator('button[type=submit]').click()
  await p.waitForURL(web + (destination || '/admin/dashboard'))
}
async function check(name, run) {
  try {
    await run()
    report.cases.push({ name, status: 'pass' })
    console.log('PASS ' + name)
  } catch (error) {
    report.cases.push({ name, status: 'fail', error: error.message })
    console.log('FAIL ' + name + '\n' + error.message)
  }
}

try {
  await check('Trang chủ mobile giảm tải JavaScript và chọn đúng ảnh', async () => {
    for (const [key, origin] of [['g5', baseline], ['g6', web]]) {
      const c = await context(390)
      const p = await page(c)
      await p.addInitScript(() => sessionStorage.setItem('jb_intro_seen', '1'))
      await p.goto(origin, { waitUntil: 'networkidle' })
      await p.locator('#home-brand').waitFor()
      const metrics = await p.evaluate(() => {
        const files = performance.getEntriesByType('resource')
          .filter(e => new URL(e.name).origin === location.origin && e.decodedBodySize > 0)
          .map(e => ({ name: new URL(e.name).pathname, bytes: e.decodedBodySize }))
        const hero = document.querySelector('.nk-hero__shot')
        const heroUrl = hero.currentSrc || getComputedStyle(hero).backgroundImage.match(/url\(["']?([^"')]+)/)?.[1]
        const image = files.find(file => file.name === new URL(heroUrl, location.href).pathname)
        const scripts = files.filter(file => file.name.endsWith('.js'))
        return { scripts, jsBytes: scripts.reduce((sum, file) => sum + file.bytes, 0), image,
          imageWidth: hero.naturalWidth || null, overflow: document.documentElement.scrollWidth > innerWidth }
      })
      report.performance[key] = metrics
      assert.ok(metrics.image?.bytes)
      assert.equal(metrics.overflow, false)
      if (key === 'g6') await captureEvidence(p, resolve(output, 'home-mobile.png'))
      await c.close()
    }
    const { g5, g6 } = report.performance
    assert.ok(g6.jsBytes <= g5.jsBytes * 0.6)
    assert.ok(g6.image.bytes < g5.image.bytes)
    assert.match(g6.image.name, /campaign-1-768/)
    assert.ok(!g6.scripts.some(row => /(?:CrLobby|CrRoom|ContentStudio|AdminApp)/.test(row.name)))
  })

  await check('Giỏ khách nhập một lần và hai tài khoản lưu riêng', async () => {
    const account = await identity('member')
    const second = await identity('friend')
    for (const auth of [account, second]) {
      const token = auth.access_token
      const state = await request('/me/storefront', { token })
      await request('/me/storefront', { token, method: 'PUT', data: { revision: state.revision, cart: [], favorites: [] } })
    }

    const first = await context(1440)
    const p = await page(first)
    await p.goto(web)
    await p.evaluate(() => {
      localStorage.setItem('jb_cart', JSON.stringify([{ productId: 1, qty: 2 }]))
      localStorage.setItem('jb_favorites', JSON.stringify(['product:1', 'court:1']))
    })
    await session(p, 'member', '/cart')
    await p.getByText('Vợt kiểm thử G0', { exact: true }).waitFor()
    assert.equal(await p.evaluate(() => localStorage.getItem('jb_cart')), null)

    const otherDevice = await context(1440)
    const separate = await page(otherDevice)
    await session(separate, 'member', '/favorites')
    await separate.getByText('Vợt kiểm thử G0', { exact: true }).waitFor()
    await separate.getByText('Sân kiểm thử G0', { exact: true }).waitFor()
    await separate.waitForTimeout(400)
    await captureEvidence(separate, resolve(output, 'typed-favorites.png'))
    await otherDevice.close()

    await p.goto(web + '/checkout')
    await p.getByRole('heading', { name: 'Thông tin giao hàng' }).waitFor()
    await p.reload()
    await p.getByRole('heading', { name: 'Thông tin giao hàng' }).waitFor()
    await p.locator('[data-account-menu] > button').click()
    await p.getByRole('menu').getByText('Đăng xuất', { exact: true }).click()
    await p.waitForURL(web + '/')
    await session(p, 'friend', '/cart')
    await p.getByRole('heading', { name: 'Giỏ hàng đang trống' }).waitFor()
    const saved = await request('/me/storefront', { token: (await identity('member')).access_token })
    assert.deepEqual(saved.cart, [{ productId: 1, qty: 2 }])
    assert.deepEqual(saved.favorites, ['product:1', 'court:1'])
    await first.close()
  })

  await check('Lỗi lưu trang bị giữ dữ liệu cũ, thử lại và tải lại thành công', async () => {
    const c = await context(1440)
    const p = await page(c)
    const auth = await identity('member')
    const id = auth.user.member_id
    const path = '/members/' + id + '/equipment/1'
    await request(path, { token: auth.access_token, method: 'POST' })
    await session(p, 'member', '/equipment')
    const product = p.getByText('Vợt kiểm thử G0', { exact: true })
    const remove = p.getByRole('button', { name: 'Gỡ', exact: true })
    await product.waitFor()
    await p.route('**/api' + path, route => route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Fixture"}' }), { times: 1 })
    await remove.click()
    const error = p.getByRole('alert').filter({ hasText: 'Không lưu được thay đổi trang bị.' })
    await error.waitFor()
    assert.ok(await product.isVisible())
    await captureEvidence(p, resolve(output, 'equipment-retry.png'))
    await error.getByRole('button', { name: 'Thử lại' }).click()
    await product.waitFor({ state: 'hidden' })
    await p.reload()
    await p.getByText('Chưa có trang bị nào từ cửa hàng').waitFor()
    await p.goto(web + '/shop/1')
    const add = p.getByRole('button', { name: 'Thêm vào trang bị' })
    await add.waitFor()
    await p.route('**/api' + path, route => route.fulfill({ status: 403, contentType: 'application/json', body: '{"message":"Fixture"}' }), { times: 1 })
    await add.click()
    await error.waitFor()
    assert.ok(await add.isEnabled())
    await error.getByRole('button', { name: 'Thử lại' }).click()
    await p.getByRole('button', { name: 'Đã có trong trang bị' }).waitFor()
    await p.goto(web + '/equipment')
    await product.waitFor()
    await c.close()
  })

  await check('Quản trị ghi, duyệt và hủy trận, xem dashboard theo kỳ', async () => {
    const c = await context(1440)
    const p = await page(c)
    p.on('dialog', dialog => dialog.accept())
    await session(p, 'admin')
    await p.getByRole('heading', { name: 'Độ lấp sân trong kỳ' }).waitFor()
    await p.getByRole('button', { name: 'Xem kỳ' }).click()
    await p.getByText('Thực thu sau hoàn tiền', { exact: true }).waitFor()
    await p.waitForTimeout(650)
    await captureEvidence(p, resolve(output, 'stats.png'))
    await p.goto(web + '/admin/matches')
    await p.getByRole('button', { name: 'Ghi kết quả' }).click()
    await p.getByLabel('Mã tay vợt thứ nhất').fill('1')
    await p.getByLabel('Mã tay vợt thứ hai').fill('3')
    await p.getByLabel('Người thắng').selectOption('1')
    const note = 'Fixture Chromium ' + Date.now()
    await p.getByLabel('Ghi chú').fill(note)
    await p.getByRole('button', { name: 'Lưu kết quả' }).click()
    const row = p.getByRole('listitem').filter({ hasText: note })
    await row.getByRole('button', { name: 'Duyệt', exact: true }).click()
    await row.getByText(/Đã duyệt/).waitFor()
    await captureEvidence(p, resolve(output, 'matches.png'))
    await row.getByRole('button', { name: 'Hủy', exact: true }).click()
    await row.getByText(/Đã hủy/).waitFor()
    await c.close()
  })
} finally {
  await browser.close()
  await writeFile(resolve(output, 'smoke.json'), JSON.stringify(report, null, 2))
}
assert.equal(report.errors.length, 0)
assert.equal(report.cases.filter(row => row.status === 'pass').length, 4)
