<script setup>
import { ref, onMounted } from 'vue'
import { listOrders, stateLabel, orderError } from '../../api/orders'
import { formatCurrency } from '../../utils/labels'
const rows = ref([]),
  page = ref(1),
  pages = ref(1),
  busy = ref(false),
  error = ref('')
async function load(next = 1) {
  busy.value = true
  error.value = ''
  try {
    const r = await listOrders({ page: next })
    rows.value = r.rows
    page.value = next
    pages.value = r.pagination?.last_page || 1
  } catch (e) {
    error.value = orderError(e)
  } finally {
    busy.value = false
  }
}
onMounted(() => load())
</script>
<template>
  <section class="max-w-5xl mx-auto py-6">
    <h1 class="page-title">Đơn hàng của tôi</h1>
    <p class="lede mt-3">
      Theo dõi trạng thái và xem lại tổng tiền đã xác nhận.
    </p>
    <p v-if="busy" role="status" class="mt-6">Đang tải đơn…</p>
    <div v-if="error" role="alert" class="surface p-5 mt-5">
      {{ error }} <button class="btn-text" @click="load(page)">Thử lại</button>
    </div>
    <p v-else-if="!busy && !rows.length" class="surface p-6 mt-6">
      Bạn chưa có đơn hàng.
      <RouterLink to="/shop" class="btn-text">Mua sắm</RouterLink>
    </p>
    <ul v-else class="space-y-4 mt-6">
      <li
        v-for="order in rows"
        :key="order.id"
        class="surface p-5 flex flex-wrap justify-between gap-4"
      >
        <div class="min-w-0">
          <RouterLink
            :to="`/orders/${order.public_id || order.id}`"
            class="font-bold break-all"
            >{{ order.public_id || `Đơn #${order.id}` }}</RouterLink
          >
          <p class="text-sm mt-2">
            {{ stateLabel(order.fulfillment_status) }} ·
            {{ stateLabel(order.payment_status) }}
          </p>
        </div>
        <strong>{{ formatCurrency(order.total) }}</strong>
      </li>
    </ul>
    <div class="flex items-center justify-between gap-4 mt-6">
      <button
        class="btn-text"
        :disabled="busy || page <= 1"
        @click="load(page - 1)"
      >
        Trang trước</button
      ><span>{{ page }}/{{ pages }}</span
      ><button
        class="btn-text"
        :disabled="busy || page >= pages"
        @click="load(page + 1)"
      >
        Trang sau
      </button>
    </div>
  </section>
</template>
