import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { captureEvidence } from './evidence-screenshot.mjs'

const web = 'http://127.0.0.1:15175'
const api = 'http://127.0.0.1:18085'
const output = resolve(process.env.G45_REPORTS || '../reports')
const report = { g4: [], g5: [], pageErrors: [] }
const fixture = await fetch(api + '/__g5').then(response => response.json())
assert.equal(fixture.database, 'synthetic-sqlite')
assert.equal(fixture.external_providers, 'disabled')

async function request(path, { method = 'GET', token, body } = {}) {
  const response = await fetch(api + '/api' + path, {
    method,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  const result = await response.json()
  assert.ok(response.ok, `${method} ${path}: ${response.status} ${result.message}`)
  return result.data
}

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE, headless: true })

async function page(name, width) {
  const context = await browser.newContext({ viewport: { width, height: width < 500 ? 844 : 970 }, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh' })
  await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort())
  const data = await request('/login', { method: 'POST', body: { email: name + '@g0.example.test', password: 'g0-fixture-password' } })
  const token = data.access_token ?? data.token
  assert.ok(token)
  await context.addInitScript(value => localStorage.setItem('bm_token', value), token)
  const page = await context.newPage()
  page.setDefaultTimeout(12000)
  page.on('pageerror', error => report.pageErrors.push(error.message))
  return { page, token }
}

async function record(phase, name, fn) {
  const result = { name }
  try {
    result.evidence = await fn()
    result.status = 'pass'
  } catch (error) {
    result.status = 'fail'
    result.error = error.message
  }
  report[phase].push(result)
  console.log(`${phase} ${result.status} ${name}`)
  if (result.error) console.log(result.error)
}

await mkdir(resolve(output, 'g4'), { recursive: true })
await mkdir(resolve(output, 'g5'), { recursive: true })
const g4 = (name, fn) => record('g4', name, fn)
const g5 = (name, fn) => record('g5', name, fn)

try {
  const { page: member, token } = await page('member', 390)
  const { page: admin } = await page('admin', 1440)
  const courts = await request('/courts')
  const courtId = (Array.isArray(courts) ? courts : courts.data)[0].id
  const date = new Date(Date.now() + 6 * 86400000).toISOString().slice(0, 10)
  const customer = 'G4 fixture ' + randomUUID().slice(0, 8)
  const booking = await request('/bookings', { method: 'POST', token, body: {
    court_id: courtId, booking_date: date, request_key: randomUUID(),
    slots: [{ court_number: 1, start_time: '08:00', hours: 2 }], customer_name: customer,
    customer_phone: '0900000000', customer_email: 'member@g0.example.test', payment_method: 'venue',
  } })
  await g4('Khách mở lịch và thấy trạng thái chưa thu tại sân', async () => {
    await member.goto(web + '/my-bookings')
    await member.getByRole('heading', { name: 'Lịch của tôi' }).waitFor()
    await member.locator(`a[href="/my-bookings/${booking.id}"]`).click()
    await member.getByRole('heading', { name: 'Chi tiết lịch sân' }).waitFor()
    await member.getByRole('button', { name: 'Hủy lịch', exact: true }).waitFor()
    assert.match(await member.locator('main').innerText(), /Chưa thu/)
    return captureEvidence(member, resolve(output, 'g4/customer-mobile.png'))
  })
  await g4('Điều hành tạo và gỡ khóa bảo trì trên lịch', async () => {
    await admin.goto(web + '/admin/bookings')
    await admin.getByRole('heading', { name: 'Lịch quản trị sân' }).waitFor()
    await admin.getByLabel('Ngày bắt đầu').fill(date)
    await admin.getByRole('button', { name: 'Tải lịch' }).click()
    await admin.getByText(customer).waitFor()
    await admin.getByRole('button', { name: 'Khóa bảo trì', exact: true }).click()
    await admin.getByLabel('Lý do', { exact: true }).fill('Fixture bảo trì G4')
    await admin.getByRole('button', { name: 'Lưu lịch' }).click()
    await admin.getByText('Fixture bảo trì G4').waitFor()
    const evidence = await captureEvidence(admin, resolve(output, 'g4/admin-calendar.png'))
    await admin.getByRole('button', { name: 'Gỡ khóa', exact: true }).click()
    await admin.getByLabel('Lý do gỡ').fill('Đã kiểm tra sân')
    await admin.getByRole('button', { name: 'Xác nhận gỡ' }).click()
    await admin.getByText('Fixture bảo trì G4').waitFor({ state: 'hidden' })
    return evidence
  })
  await request(`/bookings/${booking.id}`, { method: 'PATCH', token, body: { action: 'cancel', revision: booking.revision, reason: 'Fixture cleanup' } })

  await g5('Tạo carousel, mở preview và dựng lại sau khi sửa', async () => {
    await admin.goto(web + '/admin/content-studio')
    await admin.getByRole('button', { name: 'Bài mới', exact: true }).click()
    await admin.getByLabel('Brief', { exact: true }).fill('Fixture trình duyệt G5')
    await admin.getByLabel('Tiêu đề', { exact: true }).fill('Fixture carousel G5')
    await admin.getByLabel('Câu mở đầu').fill('Carousel fixture')
    await admin.getByLabel('Caption', { exact: true }).fill('Dữ liệu tổng hợp cho kiểm thử.')
    await admin.getByLabel('Hashtag', { exact: false }).fill('#caulong #jerrybadminton #fixture')
    await admin.getByLabel('Bài giả lập, chỉ để kiểm thử').check()
    for (const [index, input] of (await admin.getByLabel('Tiêu đề slide').all()).entries()) await input.fill(`Slide kiểm thử ${index + 1}`)
    await admin.getByRole('button', { name: 'Tạo bài và dựng' }).click()
    await admin.getByRole('button', { name: 'Mở bài', exact: true }).click()
    const dialog = admin.getByRole('dialog')
    await dialog.getByText('Bài thử (mock)').waitFor()
    await dialog.locator('img[src^="blob:"]').first().waitFor()
    const evidence = await captureEvidence(admin, resolve(output, 'g5/mock-preview.png'))
    assert.equal(await dialog.getByRole('button', { name: 'Duyệt bài', exact: true }).count(), 0)
    await dialog.getByRole('button', { name: 'Sửa bài', exact: true }).click()
    await dialog.getByLabel('Tiêu đề', { exact: true }).fill('Fixture carousel G5 đã sửa')
    await dialog.getByRole('button', { name: 'Lưu và dựng lại' }).click()
    await dialog.getByText(/Đã xếp hàng dựng bản 2/).waitFor()
    await dialog.locator('img[src^="blob:"]').first().waitFor()
    await dialog.getByRole('button', { name: 'Đóng', exact: true }).click()
    return evidence
  })
  await g5('Đăng ký nguồn thử, lưu quyền và cấu hình', async () => {
    await admin.getByText('Nguồn và quyền sử dụng', { exact: true }).click()
    await admin.getByLabel('URL nguồn HTTPS').fill('https://fixture.example.test/' + randomUUID())
    const registration = admin.waitForResponse(response => response.url().endsWith('/content-studio/sources') && response.request().method() === 'POST')
    await admin.getByRole('button', { name: 'Ghi nhận nguồn' }).click()
    const registered = await registration
    assert.ok(registered.ok(), `Source registration returned ${registered.status()}: ${(await registered.json()).message}`)
    await admin.getByLabel('Trạng thái nguồn', { exact: true }).selectOption('reference_only')
    await admin.getByRole('button', { name: 'Lưu quyền' }).click()
    await admin.getByText('Đã lưu quyền sử dụng nguồn.').waitFor()
    await admin.getByText('Cấu hình và tình trạng vận hành', { exact: true }).click()
    await admin.getByLabel('Ngôn ngữ mặc định').selectOption('en')
    await admin.getByRole('button', { name: 'Lưu cấu hình' }).click()
    await admin.getByText('Đã lưu mặc định cho bài mới.').waitFor()
    await admin.getByText('Cấu hình và tình trạng vận hành', { exact: true }).scrollIntoViewIfNeeded()
    return captureEvidence(admin, resolve(output, 'g5/settings.png'), { scrollTop: false })
  })
} finally {
  await browser.close()
  await writeFile(resolve(output, 'g4/smoke.json'), JSON.stringify({ cases: report.g4, pageErrors: report.pageErrors }, null, 2))
  await writeFile(resolve(output, 'g5/smoke.json'), JSON.stringify({ cases: report.g5, pageErrors: report.pageErrors }, null, 2))
}
assert.equal(report.pageErrors.length, 0)
assert.equal([...report.g4, ...report.g5].filter(test => test.status === 'pass').length, 4)
