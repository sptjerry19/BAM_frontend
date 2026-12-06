<script setup>
import { ref, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getOrder, cancelOrder, orderError, stateLabel } from '../../api/orders'
import { formatCurrency } from '../../utils/labels'
import PaymentPanel from '../common/PaymentPanel.vue'
const route = useRoute(),
  router = useRouter(),
  order = ref(null),
  busy = ref(false),
  error = ref(''),
  reason = ref(''),
  access = ref(''),
  notice = ref('')
function capture() {
  const next = new URLSearchParams(location.hash.slice(1)).get('access')
  if (next) {
    access.value = next
    sessionStorage.setItem(`order_access:${route.params.id}`, next)
    router.replace({ path: route.path })
  } else
    access.value =
      sessionStorage.getItem(`order_access:${route.params.id}`) || ''
}
async function load() {
  busy.value = true
  error.value = ''
  try {
    order.value = await getOrder(route.params.id, access.value)
  } catch (e) {
    order.value = null
    error.value = orderError(e)
  } finally {
    busy.value = false
  }
}
onMounted(() => {
  capture()
  load()
})
watch(
  () => route.hash,
  (hash) => {
    if (hash) {
      capture()
      load()
    }
  },
)
watch(
  () => route.params.id,
  () => {
    capture()
    load()
  },
)
async function cancel() {
  busy.value = true
  error.value = ''
  try {
    order.value = await cancelOrder(route.params.id, reason.value, access.value)
    notice.value =
      order.value.fulfillment_status === 'packing'
        ? 'Đã gửi yêu cầu hủy, cửa hàng sẽ xử lý.'
        : 'Đơn đã được hủy.'
  } catch (e) {
    error.value = orderError(e)
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <section class="max-w-5xl mx-auto py-6">
    <RouterLink to="/orders" class="btn-text">← Danh sách đơn</RouterLink>
    <h1 class="page-title mt-5">Chi tiết đơn hàng</h1>
    <p v-if="busy" role="status" class="mt-5">Đang tải…</p>
    <div v-if="error" role="alert" class="surface p-5 mt-5">
      {{ error }} <button class="btn-text" @click="load">Thử lại</button>
    </div>
    <p v-if="notice" role="status" class="mt-5">{{ notice }}</p>
    <template v-if="order"
      ><div class="surface p-5 mt-6 space-y-3">
        <p class="break-all font-bold">
          {{ order.public_id || `#${order.id}` }}
        </p>
        <p>
          {{ stateLabel(order.fulfillment_status) }} ·
          {{ stateLabel(order.payment_status) }}
        </p>
        <p>{{ order.customer_name }} · {{ order.customer_phone }}</p>
        <p>{{ order.shipping_address }}</p>
        <p v-if="order.tracking_number">Vận đơn: {{ order.tracking_number }}</p>
        <p>{{ order.payment_instructions }}</p>
        <p v-if="order.expires_at">
          Hạn chờ xác nhận:
          {{ new Date(order.expires_at).toLocaleString('vi-VN') }}
        </p>
      </div>
      <PaymentPanel class="mt-5" :order="order" :access="access" @updated="load" />
      <div class="surface p-5 mt-5">
        <h2 class="font-bold text-lg">Sản phẩm và tổng tiền</h2>
        <p v-if="order.lifecycle_version !== 1" class="mt-3 text-sm">
          Dữ liệu đơn cũ chưa đối soát. Các khoản phí và ưu đãi trước G2 chưa có
          chứng từ; đơn này chỉ được xem.
        </p>
        <ul class="divide-y">
          <li
            v-for="item in order.items"
            :key="item.product_id"
            class="py-4 flex justify-between gap-3"
          >
            <span class="min-w-0 break-words"
              >{{ item.name || `Sản phẩm #${item.product_id}` }} ×
              {{ item.qty }}</span
            ><span>{{
              formatCurrency(item.line_total ?? item.price * item.qty)
            }}</span>
          </li>
        </ul>
        <dl v-if="order.lifecycle_version === 1" class="mt-4 space-y-2">
          <div
            v-for="[label, value] in [
              ['Tiền hàng', order.subtotal],
              ['Phí giao', order.shipping_fee],
              ['Giảm voucher', -order.voucher_discount],
              ['Giảm điểm', -order.points_discount],
              ['Tổng thanh toán', order.total],
            ]"
            :key="label"
            class="flex justify-between gap-3"
          >
            <dt>{{ label }}</dt>
            <dd class="font-bold">{{ formatCurrency(value) }}</dd>
          </div>
        </dl>
        <p v-else class="mt-4 font-bold">
          Tổng ghi nhận trước G2: {{ formatCurrency(order.total) }}
        </p>
      </div>
      <form
        v-if="
          order.payment_status !== 'paid' && ['pending', 'confirmed', 'packing'].includes(order.fulfillment_status)
        "
        class="surface p-5 mt-5 space-y-3"
        @submit.prevent="cancel"
      >
        <h2 class="font-bold">Yêu cầu hủy đơn</h2>
        <label class="block"
          >Lý do<input
            v-model="reason"
            required
            maxlength="1000"
            class="input-field w-full px-3 py-2 rounded-lg mt-2" /></label
        ><button
          class="btn-primary px-4 py-3 rounded-xl"
          :disabled="busy || !reason.trim() || order.cancellation_requested_at"
        >
          {{
            order.cancellation_requested_at
              ? 'Đã gửi yêu cầu'
              : 'Gửi yêu cầu hủy'
          }}
        </button>
      </form>
      <div class="surface p-5 mt-5">
        <h2 class="font-bold">Nhật ký</h2>
        <ol class="space-y-3 mt-4">
          <li v-for="event in order.events" :key="event.id">
            <p>
              {{ stateLabel(event.to_status) }} ·
              {{ new Date(event.created_at).toLocaleString('vi-VN') }}
            </p>
            <p v-if="event.reason" class="text-sm">{{ event.reason }}</p>
          </li>
        </ol>
      </div></template
    >
  </section>
</template>
