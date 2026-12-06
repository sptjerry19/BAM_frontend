import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { captureEvidence } from './evidence-screenshot.mjs'

const app = 'http://127.0.0.1:15173'
const api = 'http://127.0.0.1:18080'
assert.equal((await fetch(api + '/__g3').then((r) => r.json())).fixture, 'g3')
const output = new URL('../../reports/g3/', import.meta.url)
await mkdir(output, { recursive: true })
const browser = await chromium.launch({
  headless: true,
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
    ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
    : { channel: 'chrome' }),
})
const results = []

async function context(width) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    locale: 'vi-VN',
  })
  await context.route('**/*', (r) =>
    new URL(r.request().url()).hostname === '127.0.0.1'
      ? r.continue()
      : r.abort(),
  )
  await context.addInitScript(() =>
    sessionStorage.setItem('jb_intro_seen', '1'),
  )
  return context
}

async function shot(page, file) {
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
    true,
  )
  const url = new URL(file, output)
  const { fileURLToPath } = await import('node:url')
  await captureEvidence(page, fileURLToPath(url))
}

try {
  for (const width of [1440, 390]) {
    const customer = await context(width)
    const operator = await context(width)
    try {
      const page = await customer.newPage()
      await page.goto(app + '/shop')
      await page.evaluate(() => {
        localStorage.setItem(
          'jb_cart',
          JSON.stringify([{ productId: 1, qty: 1 }]),
        )
        sessionStorage.setItem(
          'jb_checkout',
          JSON.stringify({
            name: 'Khách kiểm thử G3',
            phone: '0900000000',
            email: 'guest@g3.example.test',
            address: 'Địa chỉ giả lập',
          }),
        )
      })
      await page.goto(app + '/checkout/confirm')
      await page.getByTestId('quote-total').waitFor()
      const methods = page.getByLabel('Chọn phương thức')
      await methods.selectOption('bank')
      assert.deepEqual(
        await methods
          .locator('option')
          .evaluateAll((options) => options.map((option) => option.value)),
        ['cod', 'bank'],
      )
      await page
        .getByRole('button', { name: 'Xác nhận đặt đơn', exact: true })
        .click()
      await page.getByRole('link', { name: 'Xem chi tiết đơn hàng' }).click()
      await page.getByText('Nội dung chuyển khoản', { exact: true }).waitFor()
      const id = new URL(page.url()).pathname.split('/').pop()
      await shot(page, `bank-${width}.png`)

      const admin = await operator.newPage()
      await admin.goto(app + '/login')
      await admin.locator('input[type=email]').fill('admin@g0.example.test')
      await admin.locator('input[type=password]').fill('g0-fixture-password')
      await admin.locator('button[type=submit]').click()
      await admin.waitForURL('**/admin/dashboard')
      await admin.goto(app + '/admin/orders?order=' + id)
      await admin.getByLabel('Số tiền thực nhận').fill('500000')
      await admin.getByLabel('Mã giao dịch trên sao kê').fill('G3-IN-' + id)
      await admin.getByLabel('Lý do đối soát').fill('Đối chiếu sao kê tổng hợp')
      await admin.getByRole('button', { name: 'Ghi nhận chứng từ' }).click()
      await admin.getByLabel('Số tiền thực nhận').waitFor({ state: 'hidden' })
      await page.reload()
      await page
        .getByLabel('Lý do yêu cầu hoàn toàn phần')
        .fill('Khách thử nghiệm yêu cầu hủy')
      await page.getByRole('button', { name: 'Yêu cầu hoàn tiền' }).click()
      await page.getByText('Hoàn tiền · Chờ xử lý', { exact: false }).waitFor()
      await admin.goto(app + '/admin/payments')
      await admin.getByLabel('Lọc giao dịch').selectOption('refund')
      await admin.locator(`a[href*="order=${id}"]`).click()
      await admin.getByLabel('Mã chứng từ hoàn tiền').fill('G3-OUT-' + id)
      await admin
        .getByLabel('Lý do phê duyệt')
        .fill('Đã đối chiếu chứng từ tổng hợp')
      await admin.getByRole('button', { name: 'Xác nhận đã hoàn tiền' }).click()
      await admin
        .getByText('Hoàn tiền · Đã hoàn tiền', { exact: false })
        .waitFor()
      await shot(admin, `refund-${width}.png`)
      await page.reload()
      await page
        .getByText('Hoàn tiền · Đã hoàn tiền', { exact: false })
        .waitFor()
      await page.goto(app + '/payment/result?resultCode=0&orderId=' + id)
      await page.getByRole('heading', { name: 'Kiểm tra thanh toán' }).waitFor()
      assert.equal(
        await page.getByText('Đã thu tiền', { exact: true }).count(),
        0,
      )
      results.push({ width, status: 'pass' })
    } finally {
      await customer.close()
      await operator.close()
    }
  }
} finally {
  await browser.close()
  await writeFile(
    new URL('browser.json', output),
    JSON.stringify({ results }, null, 2),
  )
  console.log(JSON.stringify({ results }))
}
