import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { captureEvidence } from './evidence-screenshot.mjs'

const api = 'http://127.0.0.1:18080',
  web = 'http://127.0.0.1:15173'
assert.equal((await fetch(`${api}/__g2`).then((r) => r.json())).fixture, 'g2')
const output = fileURLToPath(
  new URL('../../reports/g2/header/', import.meta.url),
)
await mkdir(output, { recursive: true })
const browser = await chromium.launch({
  headless: true,
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
    ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
    : { channel: 'chrome' }),
})
const report = {
  startedAt: new Date().toISOString(),
  scope:
    'Live navigation bounds and PNG viewport dimensions, initial/scroll/focus on checkout and shop',
  results: [],
}
function validate(capture) {
  assert.ok(capture.header, 'Public navigation is missing')
  assert.ok(
    Math.abs(capture.header.top - capture.expectedHeaderTop) <= 1,
    'Header is detached from viewport top',
  )
  if (capture.bottom)
    assert.ok(
      Math.abs(capture.bottom.bottom - capture.viewport.height) <= 1,
      'Bottom navigation is detached from viewport bottom',
    )
  assert.equal(
    capture.image.width,
    Math.round(capture.viewport.width * capture.viewport.scale),
    'Image width must match the viewport',
  )
  assert.equal(
    capture.image.height,
    Math.round(capture.viewport.height * capture.viewport.scale),
    'Image height must match the viewport; full-page captures misplace sticky/fixed navigation',
  )
}
try {
  for (const width of [320, 360, 390, 768, 1024, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: width < 768 ? 844 : 1000 },
      locale: 'vi-VN',
    })
    await context.route('**/*', (r) =>
      new URL(r.request().url()).hostname === '127.0.0.1'
        ? r.continue()
        : r.abort(),
    )
    await context.addInitScript(() => {
      sessionStorage.setItem('jb_intro_seen', '1')
      localStorage.setItem(
        'jb_cart',
        JSON.stringify([{ productId: 1, qty: 1 }]),
      )
      sessionStorage.setItem(
        'jb_checkout',
        JSON.stringify({
          name: 'Header regression',
          phone: '0900000000',
          email: 'header@example.test',
          address: 'Synthetic fixture address',
          payment_method: 'cod',
          voucher_code: 'G2-FIXTURE',
        }),
      )
    })
    const page = await context.newPage()
    for (const [name, path] of [
      ['checkout', '/checkout/confirm'],
      ['shop', '/shop'],
    ]) {
      const captures = []
      try {
        await page.goto(web + path)
        if (name === 'checkout') await page.getByTestId('quote-total').waitFor()
        await page.waitForTimeout(400)
        captures.push(
          await captureEvidence(page, `${output}/${width}-${name}-top.png`),
        )
        validate(captures.at(-1))
        await page.evaluate(() =>
          window.scrollTo({ top: 450, behavior: 'instant' }),
        )
        captures.push(
          await captureEvidence(
            page,
            `${output}/${width}-${name}-scrolled.png`,
            { scrollTop: false },
          ),
        )
        validate(captures.at(-1))
        if (name === 'checkout') {
          await page
            .getByLabel('Mã voucher', { exact: true })
            .fill('G2-FIXTURE')
          await page.getByRole('button', { name: 'Cập nhật báo giá' }).click()
          await page.getByTestId('quote-total').waitFor()
          captures.push(
            await captureEvidence(
              page,
              `${output}/${width}-${name}-after-action.png`,
            ),
          )
          validate(captures.at(-1))
        }
        report.results.push({ width, route: path, status: 'pass', captures })
      } catch (e) {
        report.results.push({
          width,
          route: path,
          status: 'fail',
          reason: e.message,
          captures,
        })
      }
      console.log(
        `${report.results.at(-1).status}: ${width}px ${path}${report.results.at(-1).reason ? ' - ' + report.results.at(-1).reason : ''}`,
      )
    }
    await context.close()
  }
} finally {
  await browser.close()
  report.passed = report.results.filter((r) => r.status === 'pass').length
  report.failed = report.results.filter((r) => r.status === 'fail').length
  report.finishedAt = new Date().toISOString()
  await writeFile(
    `${output}/header-regression.json`,
    JSON.stringify(report, null, 2),
  )
  console.log(JSON.stringify({ passed: report.passed, failed: report.failed }))
  if (report.failed) process.exitCode = 1
}
