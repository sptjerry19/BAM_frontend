import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { captureEvidence } from './evidence-screenshot.mjs'
const runId = Date.now()
let productId
const web = 'http://127.0.0.1:15173',
  api = 'http://127.0.0.1:18080'
assert.equal((await fetch(`${api}/__g2`).then((r) => r.json())).fixture, 'g2')
const output = fileURLToPath(new URL('../../reports/g2/', import.meta.url))
await mkdir(output, { recursive: true })
const report = {
  scope:
    'Synthetic SQLite + local SMTP Mailpit, desktop/mobile Chromium, all external browser hosts blocked',
  results: [],
  pageErrors: [],
  startedAt: new Date().toISOString(),
}
const browser = await chromium.launch({
  headless: true,
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
    ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
    : { channel: 'chrome' }),
})
async function check(label, fn) {
  try {
    await fn()
    report.results.push({ label, status: 'pass' })
  } catch (e) {
    report.results.push({
      label,
      status: 'fail',
      reason: e.message
        .split('\n')
        .slice(0, 2)
        .join(' ')
        .replace(/https?:\/\/\S+/g, '[URL]'),
    })
  }
  console.log(
    `${report.results.at(-1).status}: ${label} ${report.results.at(-1).reason || ''}`,
  )
  await writeFile(`${output}/progress.json`, JSON.stringify(report, null, 2))
}
async function request(path, body, token, method = 'POST') {
  const r = await fetch(`${api}/api${path}`, {
    method,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  return { status: r.status, body: await r.json() }
}
async function context(viewport) {
  const c = await browser.newContext({
    viewport,
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
  })
  await c.route('**/*', (r) =>
    new URL(r.request().url()).hostname === '127.0.0.1'
      ? r.continue()
      : r.abort(),
  )
  return c
}
async function page(c) {
  const p = await c.newPage()
  p.setDefaultTimeout(10000)
  p.on('pageerror', () => report.pageErrors.push('Uncaught JavaScript error'))
  p.on('console', (m) => {
    if (/#access=|#token=/.test(m.text()))
      report.pageErrors.push('Credential fragment in console')
  })
  return p
}
async function login(p, email) {
  await p.goto(`${web}/login`)
  await p.locator('input[type=email]').fill(email)
  await p.locator('input[type=password]').fill('g0-fixture-password')
  await p.locator('button[type=submit]').click()
  await p.waitForURL(
    email.startsWith('admin') ? '**/admin/dashboard' : '**/courts',
  )
}
async function checkout(p, name) {
  await p.goto(`${web}/shop`)
  await p.evaluate(
    ({ name, productId }) => {
      localStorage.setItem('jb_cart', JSON.stringify([{ productId, qty: 1 }]))
      sessionStorage.setItem(
        'jb_checkout',
        JSON.stringify({
          name,
          phone: '0900000000',
          email: 'g2-ui@example.test',
          address: 'Synthetic fixture address',
          payment_method: 'cod',
        }),
      )
      sessionStorage.setItem('jb_intro_seen', '1')
    },
    { name, productId },
  )
  await p.goto(`${web}/checkout/confirm`)
  await p.getByTestId('quote-total').waitFor()
}
async function layout(p, path) {
  assert.equal(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
    true,
  )
  await captureEvidence(p, `${output}/${path}.png`)
  if (path.endsWith('-checkout')) {
    await p.getByTestId('quote-total').evaluate((el) => {
      const totals = el.closest('dl')
      const headerHeight =
        document.querySelector('.top-nav')?.getBoundingClientRect().height || 0
      window.scrollBy({
        top: totals.getBoundingClientRect().top - headerHeight - 16,
        behavior: 'instant',
      })
    })
    await captureEvidence(p, `${output}/${path}-summary.png`, {
      scrollTop: false,
    })
  }
}
try {
  // A fresh synthetic SKU keeps repeated acceptance runs independent of holds
  // and sales created by earlier runs; inventory is never reset behind ledgers.
  const fixtureLogin = await request('/login', {
    email: 'admin@g0.example.test',
    password: 'g0-fixture-password',
  })
  assert.equal(fixtureLogin.status, 200)
  const fixtureProduct = await request(
    '/products',
    {
      name: 'Vợt kiểm thử G2',
      brand: 'G2',
      category: 'racket',
      price: 500000,
      stock: 10,
    },
    fixtureLogin.body.data.access_token,
  )
  assert.equal(fixtureProduct.status, 201)
  productId = fixtureProduct.body.data.id
  for (const [size, viewport] of [
    ['desktop', { width: 1440, height: 1000 }],
    ['mobile', { width: 390, height: 844 }],
  ]) {
    const c = await context(viewport),
      p = await page(c)
    let guest, member
    await check(
      `${size}: authoritative quote and invalid voucher error`,
      async () => {
        await checkout(p, `G2 guest ${size} ${runId}`)
        assert.match(await p.getByTestId('quote-total').innerText(), /500/)
        await p.getByLabel('Mã voucher', { exact: true }).fill('INVALID-G2')
        await p.getByRole('button', { name: 'Cập nhật báo giá' }).click()
        await p.getByRole('alert').waitFor()
        assert.equal(
          await p
            .getByRole('button', { name: 'Xác nhận đặt đơn COD' })
            .isDisabled(),
          true,
        )
        await p.getByLabel('Mã voucher', { exact: true }).fill('G2-FIXTURE')
        await p.getByRole('button', { name: 'Cập nhật báo giá' }).click()
        await p.getByTestId('quote-total').waitFor()
        assert.match(await p.getByTestId('quote-total').innerText(), /480/)
        await layout(p, `${size}-checkout`)
      },
    )
    await check(
      `${size}: lost create response retries with same key and one order`,
      async () => {
        let first = true,
          keys = [],
          firstStatus
        await p.route(`${api}/api/orders`, async (r) => {
          const data = r.request().postDataJSON()
          keys.push(data.idempotency_key)
          assert.equal(data.status, undefined)
          assert.equal(data.items[0].price, undefined)
          if (first) {
            first = false
            const response = await r.fetch()
            firstStatus = response.status()
            await r.abort('failed')
          } else await r.continue()
        })
        await p.getByRole('button', { name: 'Xác nhận đặt đơn COD' }).click()
        await p.getByRole('alert').waitFor()
        const response = p.waitForResponse(
          (r) => r.url() === `${api}/api/orders` && r.status() === 201,
        )
        await p.getByRole('button', { name: 'Xác nhận đặt đơn COD' }).click()
        guest = (await (await response).json()).data
        await p
          .getByRole('heading', { name: 'Đơn hàng đã được ghi nhận' })
          .waitFor()
        assert.equal(firstStatus, 201)
        assert.equal(keys.length, 2)
        assert.equal(keys[0], keys[1])
        assert.equal(guest.total, 480000)
      },
    )
    await check(
      `${size}: guest private link survives refresh and can cancel`,
      async () => {
        assert.ok(guest)
        await p.getByRole('link', { name: 'Xem chi tiết đơn hàng' }).click()
        await p.waitForURL(`${web}/orders/${guest.public_id}`)
        await p
          .getByRole('heading', { name: 'Sản phẩm và tổng tiền' })
          .waitFor()
        await p.reload()
        await p
          .getByRole('heading', { name: 'Sản phẩm và tổng tiền' })
          .waitFor()
        await layout(p, `${size}-guest-order`)
        await p
          .getByLabel('Lý do', { exact: true })
          .fill('Synthetic cancellation')
        await p
          .getByRole('button', { name: 'Gửi yêu cầu hủy', exact: true })
          .click()
        await p.getByText('Đơn đã được hủy.', { exact: true }).waitFor()
        assert.equal(await p.locator('form').count(), 0)
      },
    )
    await check(
      `${size}: guessed order URL without private capability reveals no details`,
      async () => {
        const other = await context(viewport),
          q = await page(other)
        await q.goto(`${web}/orders/${guest.public_id}`)
        await q.getByRole('alert').waitFor()
        assert.equal(
          await q
            .getByRole('heading', { name: 'Sản phẩm và tổng tiền' })
            .count(),
          0,
        )
        await other.close()
      },
    )
    await c.close()
    const mc = await context(viewport),
      m = await page(mc)
    await check(
      `${size}: member quote consumes explicit points and lists persisted order`,
      async () => {
        await login(m, 'member@g0.example.test')
        await checkout(m, `G2 member ${size} ${runId}`)
        await m.getByLabel('Mã voucher', { exact: true }).fill('G2-FIXTURE')
        await m.getByLabel(/Điểm sử dụng/).fill('100')
        await m.getByRole('button', { name: 'Cập nhật báo giá' }).click()
        await m.getByTestId('quote-total').waitFor()
        assert.match(await m.getByTestId('quote-total').innerText(), /479/)
        const response = m.waitForResponse(
          (r) => r.url() === `${api}/api/orders` && r.status() === 201,
        )
        await m.getByRole('button', { name: 'Xác nhận đặt đơn COD' }).click()
        member = (await (await response).json()).data
        await m.getByRole('link', { name: 'Xem chi tiết đơn hàng' }).waitFor()
        assert.equal(member.guest_access, undefined)
        assert.equal(member.total, 479000)
        await m.goto(`${web}/orders`)
        await m
          .getByRole('link', { name: member.public_id, exact: true })
          .waitFor()
        await m.reload()
        await m
          .getByRole('link', { name: member.public_id, exact: true })
          .waitFor()
        await layout(m, `${size}-history`)
      },
    )
    const ac = await context(viewport),
      a = await page(ac)
    await check(
      `${size}: admin filters and completes legal COD lifecycle`,
      async () => {
        assert.ok(member)
        await login(a, 'admin@g0.example.test')
        await a.goto(`${web}/admin/orders`)
        await a
          .getByLabel('Khách hàng', { exact: true })
          .fill(`G2 member ${size} ${runId}`)
        await a.getByRole('button', { name: 'Lọc đơn' }).click()
        await a
          .getByRole('button')
          .filter({ hasText: member.public_id })
          .click()
        for (const status of ['confirmed', 'packing', 'shipped', 'delivered']) {
          await a.getByLabel(/Chuyển trạng thái/).selectOption(status)
          await a
            .getByLabel('Lý do / bằng chứng xử lý', { exact: true })
            .fill(`G2 fixture ${status}`)
          if (status === 'shipped')
            await a.getByLabel('Mã vận đơn', { exact: true }).fill('G2-TRACK')
          if (status === 'delivered') await a.getByRole('checkbox').check()
          const response = a.waitForResponse(
            (r) =>
              r.url() === `${api}/api/admin/orders/${member.public_id}` &&
              r.request().method() === 'PATCH',
          )
          await a
            .getByRole('button', { name: 'Lưu trạng thái', exact: true })
            .click()
          assert.equal((await response).status(), 200)
          await a
            .getByRole('button', { name: 'Lưu trạng thái', exact: true })
            .waitFor({ state: status === 'delivered' ? 'hidden' : 'visible' })
        }
        await a
          .locator('article')
          .getByText('Đã giao / Đã thu tiền', { exact: true })
          .waitFor()
        await layout(a, `${size}-admin-order`)
      },
    )
    await check(
      `${size}: customer sees delivered payment state after refresh`,
      async () => {
        await m.goto(`${web}/orders/${member.public_id}`)
        await m.getByText('Đã giao · Đã thu tiền', { exact: true }).waitFor()
        assert.equal(
          await m
            .getByRole('button', { name: 'Gửi yêu cầu hủy', exact: true })
            .count(),
          0,
        )
        await layout(m, `${size}-delivered-order`)
      },
    )
    await check(
      `${size}: admin creates and disables real server promotion`,
      async () => {
        await a.goto(`${web}/admin/promotions`)
        const code = `UI-G2-${size}-${Date.now()}`.toUpperCase()
        await a.getByLabel('Mã', { exact: true }).fill(code)
        await a
          .getByLabel('Giá trị (VND hoặc %)', { exact: true })
          .fill('10000')
        const response = a.waitForResponse(
          (r) =>
            r.url() === `${api}/api/admin/promotions` &&
            r.request().method() === 'POST',
        )
        await a
          .getByRole('button', { name: 'Lưu voucher', exact: true })
          .click()
        assert.equal((await response).status(), 200)
        await a.getByRole('button').filter({ hasText: code }).click()
        await a.getByLabel('Bật voucher', { exact: true }).uncheck()
        await a
          .getByRole('button', { name: 'Lưu voucher', exact: true })
          .click()
        await a
          .getByRole('status')
          .filter({ hasText: 'Đã lưu khuyến mãi.' })
          .waitFor()
        await layout(a, `${size}-promotions`)
      },
    )
    await ac.close()
    await mc.close()
  }
  await check(
    'SMTP order notifications include action link and no duplicate order on retry',
    async () => {
      const messages = await fetch(
        'http://127.0.0.1:18025/api/v1/messages',
      ).then((r) => r.json())
      assert.ok(messages.total >= 8)
      const mail = await fetch(
        `http://127.0.0.1:18025/api/v1/message/${messages.messages[0].ID}`,
      ).then((r) => r.json())
      assert.match(mail.Text, /127\.0\.0\.1:15173\/orders\//)
      const login = await request('/login', {
        email: 'admin@g0.example.test',
        password: 'g0-fixture-password',
      })
      const orders = await request(
        `/admin/orders?search=${runId}`,
        null,
        login.body.data.access_token,
        'GET',
      )
      const groups = {}
      for (const o of orders.body.data)
        groups[o.customer_name] = (groups[o.customer_name] || 0) + 1
      assert.ok(Object.values(groups).every((n) => n === 1))
    },
  )
} finally {
  await browser.close()
  report.passed = report.results.filter((r) => r.status === 'pass').length
  report.failed = report.results.filter((r) => r.status === 'fail').length
  report.finishedAt = new Date().toISOString()
  await writeFile(
    `${output}/browser-smoke.json`,
    JSON.stringify(report, null, 2),
  )
  console.log(JSON.stringify(report, null, 2))
  if (report.failed || report.pageErrors.length) process.exitCode = 1
}
