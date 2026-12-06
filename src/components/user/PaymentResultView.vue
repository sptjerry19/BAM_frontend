<script setup>
import { onMounted, ref } from 'vue'
import { getOrder, orderError, stateLabel } from '../../api/orders'

const id = sessionStorage.getItem('jb_payment_order')
const order = ref(null)
const error = ref('')
const busy = ref(false)
async function refresh() {
  if (!id) return
  busy.value = true
  error.value = ''
  try {
    order.value = await getOrder(
      id,
      sessionStorage.getItem(`order_access:${id}`),
    )
  } catch (e) {
    error.value = orderError(e)
  } finally {
    busy.value = false
  }
}
onMounted(refresh)
</script>
<template>
  <section class="max-w-xl mx-auto space-y-5 py-6">
    <h1 class="page-title">Kiểm tra thanh toán</h1>
    <p v-if="busy" role="status">Đang kiểm tra…</p>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="order">
      Trạng thái từ hệ thống · {{ stateLabel(order.payment_status) }}
    </p>
    <p v-else>
      Hãy mở chi tiết đơn từ liên kết đã lưu hoặc email để xem trạng thái.
    </p>
    <RouterLink v-if="order" :to="`/orders/${id}`" class="btn-text block"
      >Về chi tiết đơn</RouterLink
    >
    <button v-if="id" class="btn-text block" :disabled="busy" @click="refresh">
      Kiểm tra lại
    </button>
    <RouterLink
      to="/orders"
      class="btn-primary inline-block rounded-xl px-4 py-3"
      >Đơn hàng của tôi</RouterLink
    >
  </section>
</template>
