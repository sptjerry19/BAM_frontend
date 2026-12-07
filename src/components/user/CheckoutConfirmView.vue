<script setup>
import { ref, inject, onMounted, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useAuth } from '../../composables/useAuth'
import {
  checkoutStorageKey,
  readCheckout,
  writeCheckout,
  clearCheckout,
} from '../../composables/useCheckout'
import {
  quoteOrder,
  submitOrder,
  listPromotions,
  getWallet,
  orderError,
  paymentMethods,
} from '../../api/orders'
import { formatCurrency } from '../../utils/labels'

const router = useRouter(),
  { isAuthenticated } = useAuth()
const cart = inject('cart'),
  removePurchased = inject('removePurchased')
const waitForStorefront = inject('waitForStorefront')
const attemptKey = checkoutStorageKey('jb_order_attempt')
const checkout = ref(readCheckout()),
  quote = ref(null),
  busy = ref(false),
  error = ref(''),
  result = ref(null)
const voucher = ref(checkout.value.voucher_code || ''),
  points = ref(0),
  promotions = ref([]),
  availablePoints = ref(0)
const methods = ref(['cod'])
const method = ref('cod')
const methodLabels = { cod: 'Thanh toán khi nhận hàng (COD)', bank: 'Chuyển khoản ngân hàng', momo: 'MoMo Sandbox' }
const fingerprint = computed(() =>
  JSON.stringify({
    items: cart.value.map((i) => ({
      product_id: String(i.productId),
      qty: Number(i.qty),
    })),
    voucher_code: voucher.value.trim().toUpperCase(),
    points_to_use: Number(points.value),
  }),
)
let quotedFingerprint = ''
watch(fingerprint, () => {
  quote.value = null
})
function pricingBody() {
  return JSON.parse(fingerprint.value)
}
async function refreshQuote() {
  error.value = ''
  busy.value = true
  quote.value = null
  const current = fingerprint.value
  try {
    const next = await quoteOrder(pricingBody())
    if (current === fingerprint.value) {
      quote.value = next
      quotedFingerprint = current
      writeCheckout({ voucher_code: voucher.value })
    }
  } catch (e) {
    error.value = orderError(e)
  } finally {
    busy.value = false
  }
}
onMounted(async () => {
  await waitForStorefront()
  if (!cart.value.length) return router.replace('/cart')
  if (
    ![
      checkout.value.name,
      checkout.value.phone,
      checkout.value.email,
      checkout.value.address,
    ].every((v) => v?.trim())
  )
    return router.replace('/checkout')
  try {
    methods.value = await paymentMethods()
    promotions.value = (await listPromotions()).rows
    if (isAuthenticated.value)
      availablePoints.value = (await getWallet()).available
  } catch (e) {
    error.value = orderError(e)
  }
  await refreshQuote()
})
async function place() {
  if (!quote.value || quotedFingerprint !== fingerprint.value || busy.value)
    return
  busy.value = true
  error.value = ''
  const body = {
    ...pricingBody(),
    customer_name: checkout.value.name,
    customer_phone: checkout.value.phone,
    customer_email: checkout.value.email,
    shipping_address: checkout.value.address,
    note: checkout.value.note || null,
    payment_method: method.value,
  }
  const content = JSON.stringify(body)
  let attempt
  try {
    attempt = JSON.parse(sessionStorage.getItem(attemptKey) || 'null')
  } catch {}
  if (attempt?.content !== content) {
    attempt = { content, key: crypto.randomUUID() }
    sessionStorage.setItem(attemptKey, JSON.stringify(attempt))
  }
  try {
    result.value = await submitOrder({
      ...body,
      idempotency_key: attempt.key,
      quote_hash: quote.value.quote_hash,
      quote_expires_at: quote.value.quote_expires_at,
    })
    await removePurchased(body.items)
    clearCheckout()
    sessionStorage.removeItem(attemptKey)
  } catch (e) {
    error.value = orderError(e)
    if ([409, 422].includes(e?.response?.status)) quote.value = null
  } finally {
    busy.value = false
  }
}
const orderLink = computed(() =>
  result.value
    ? `/orders/${result.value.public_id}${result.value.guest_access ? '#access=' + result.value.guest_access : ''}`
    : '',
)
async function copyLink() {
  try {
    await navigator.clipboard.writeText(
      new URL(orderLink.value, location.origin).href,
    )
  } catch {
    error.value =
      'Chưa sao chép được. Hãy mở chi tiết và giữ lại liên kết riêng từ email.'
  }
}
</script>
<template>
  <section class="max-w-5xl mx-auto py-6">
    <template v-if="result">
      <h1 class="page-title">Đơn hàng đã được ghi nhận</h1>
      <p class="lede mt-3">{{ result.payment_method === 'cod' ? 'Chờ cửa hàng xác nhận. Thanh toán khi nhận hàng.' : 'Mở chi tiết đơn để xem hướng dẫn thanh toán.' }}</p>
      <div class="surface p-6 mt-6 space-y-4">
        <p class="break-all">Mã đơn: {{ result.public_id }}</p>
        <p class="text-xl font-bold">{{ formatCurrency(result.total) }}</p>
        <p v-if="result.guest_access">
          Giữ liên kết riêng dưới đây để tra cứu và hủy đơn. Chỉ chia sẻ với
          người được phép xem đơn.
        </p>
        <RouterLink
          :to="orderLink"
          class="btn-primary inline-block px-5 py-3 rounded-xl"
          >Xem chi tiết đơn hàng</RouterLink
        >
        <p v-if="result.guest_access">
          <button class="btn-text" @click="copyLink">
            Sao chép liên kết riêng
          </button>
        </p>
        <p v-if="error" role="alert">{{ error }}</p>
      </div>
    </template>
    <template v-else>
      <RouterLink to="/checkout" class="btn-text"
        >← Thông tin giao hàng</RouterLink
      >
      <h1 class="page-title mt-5">Xác nhận đơn hàng</h1>
      <p class="lede mt-3">
        Giá và ưu đãi được cửa hàng tính lại trước khi đặt đơn.
      </p>
      <div class="grid md:grid-cols-2 gap-6 mt-6 min-w-0">
        <div class="space-y-5 min-w-0">
          <div class="surface p-5 space-y-2">
            <h2 class="font-bold">Giao tới</h2>
            <p>{{ checkout.name }} · {{ checkout.phone }}</p>
            <p class="break-all">{{ checkout.email }}</p>
            <p>{{ checkout.address }}</p>
          </div>
          <form class="surface p-5 space-y-4" @submit.prevent="refreshQuote">
            <h2 class="font-bold">Ưu đãi từ cửa hàng</h2>
            <label class="block"
              >Mã voucher<input
                v-model="voucher"
                class="input-field w-full mt-2 px-3 py-2 rounded-lg"
                maxlength="40"
            /></label>
            <ul v-if="promotions.length" class="space-y-2">
              <li v-for="promo in promotions" :key="promo.id">
                <button
                  type="button"
                  class="btn-text text-sm"
                  @click="voucher = promo.code"
                >
                  {{ promo.code }} · Đơn từ
                  {{ formatCurrency(promo.min_subtotal) }}
                </button>
              </li>
            </ul>
            <p v-else class="text-sm">Chưa có voucher đang áp dụng.</p>
            <label v-if="isAuthenticated" class="block"
              >Điểm sử dụng (khả dụng {{ availablePoints }})<input
                v-model.number="points"
                type="number"
                :min="0"
                :max="availablePoints"
                class="input-field w-full mt-2 px-3 py-2 rounded-lg"
            /></label>
            <p class="text-sm">
              1 điểm = 10đ. Điểm mua hàng độc lập với điểm xếp hạng.
            </p>
            <button class="btn-primary px-4 py-3 rounded-xl" :disabled="busy">
              {{ busy ? 'Đang tính…' : 'Cập nhật báo giá' }}
            </button>
          </form>
          <div class="surface p-5">
            <h2 class="font-bold">Phương thức thanh toán</h2>
            <label class="block mt-2">Chọn phương thức
              <select v-model="method" :disabled="busy" class="input-field w-full p-2 rounded-lg">
                <option v-for="option in methods" :key="option" :value="option">{{ methodLabels[option] }}</option>
              </select>
            </label>
            <p class="text-sm mt-2">
              Giữ tồn 24 giờ để chờ xác nhận. Phí giao 30.000đ, miễn phí từ
              500.000đ trước giảm giá.
            </p>
          </div>
        </div>
        <div class="surface p-5 min-w-0">
          <h2 class="font-bold text-xl">Tổng thanh toán</h2>
          <p v-if="busy" role="status" class="mt-4">Đang xử lý…</p>
          <template v-if="quote"
            ><ul class="mt-4 divide-y">
              <li
                v-for="item in quote.items"
                :key="item.product_id"
                class="py-3 flex justify-between gap-3"
              >
                <span class="min-w-0 break-words"
                  >{{ item.name }} × {{ item.qty }}</span
                ><span class="shrink-0">{{
                  formatCurrency(item.line_total)
                }}</span>
              </li>
            </ul>
            <dl class="space-y-3 mt-5">
              <div
                v-for="[label, value] in [
                  ['Tiền hàng', quote.subtotal],
                  ['Phí giao hàng', quote.shipping_fee],
                  ['Giảm voucher', -quote.voucher_discount],
                  ['Giảm điểm', -quote.points_discount],
                ]"
                :key="label"
                class="flex justify-between gap-2"
              >
                <dt>{{ label }}</dt>
                <dd>{{ formatCurrency(value) }}</dd>
              </div>
              <div
                class="flex justify-between gap-2 font-bold text-xl border-t pt-4"
              >
                <dt>Phải thanh toán</dt>
                <dd data-testid="quote-total">
                  {{ formatCurrency(quote.total) }}
                </dd>
              </div>
            </dl>
          </template>
          <p v-else-if="!busy" class="mt-4">
            Cập nhật báo giá để xác nhận số tiền mới.
          </p>
          <p v-if="error" role="alert" class="text-red-500 mt-4">{{ error }}</p>
          <button
            class="btn-primary w-full mt-6 px-4 py-3 rounded-xl"
            :disabled="!quote || busy"
            @click="place"
          >
            {{ busy ? 'Đang xử lý…' : method === 'cod' ? 'Xác nhận đặt đơn COD' : 'Xác nhận đặt đơn' }}
          </button>
        </div>
      </div>
    </template>
  </section>
</template>
