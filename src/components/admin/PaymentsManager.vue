<script setup>
import { onMounted, ref } from 'vue'
import { listPayments, orderError, stateLabel } from '../../api/orders'
import { formatCurrency } from '../../utils/labels'

const rows = ref([])
const page = ref(1)
const pages = ref(1)
const pending = ref(false)
const error = ref('')
const filter = ref('')
async function load(target = 1) {
  pending.value = true
  error.value = ''
  try {
    const result = await listPayments({ page: target, filter: filter.value })
    rows.value = result.rows
    page.value = target
    pages.value = result.pagination?.last_page || 1
  } catch (e) {
    error.value = orderError(e)
  } finally {
    pending.value = false
  }
}
onMounted(() => load())
</script>
<template>
  <section class="space-y-5">
    <h1 class="text-3xl font-bold">Đối soát thanh toán</h1>
    <label class="block"
      >Lọc giao dịch
      <select
        v-model="filter"
        class="input-field p-2 rounded-lg ml-2"
        @change="load()"
      >
        <option value="">Tất cả</option>
        <option value="review">Cần đối soát</option>
        <option value="pending">Chờ thanh toán</option>
        <option value="refund">Chờ hoàn tiền</option>
      </select>
    </label>
    <p v-if="pending" role="status">Đang tải…</p>
    <p v-if="error" role="alert">
      {{ error }} <button class="btn-text" @click="load(page)">Thử lại</button>
    </p>
    <p v-if="!pending && !error && !rows.length">Chưa có giao dịch phù hợp.</p>
    <ul class="space-y-3">
      <li v-for="row in rows" :key="row.id" class="surface p-4 space-y-2">
        <RouterLink
          :to="{ name: 'admin-orders', query: { order: row.public_id } }"
          class="btn-text break-all"
          >{{ row.reference }}</RouterLink
        >
        <p>
          {{ row.provider.toUpperCase() }} · {{ formatCurrency(row.amount) }} ·
          {{ stateLabel(row.status) }}
        </p>
        <p v-if="Number(row.mismatches)" class="text-amber-600">
          Có chứng từ sai số tiền
        </p>
        <p v-if="row.refund_status">
          Hoàn tiền · {{ stateLabel(row.refund_status) }}
        </p>
      </li>
    </ul>
    <div class="flex justify-between gap-3">
      <button
        class="btn-text"
        :disabled="pending || page <= 1"
        @click="load(page - 1)"
      >
        Trang trước
      </button>
      <span>{{ page }}/{{ pages }}</span>
      <button
        class="btn-text"
        :disabled="pending || page >= pages"
        @click="load(page + 1)"
      >
        Trang sau
      </button>
    </div>
  </section>
</template>
