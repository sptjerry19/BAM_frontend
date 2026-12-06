<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import { listBookings, bookingLabel, bookingError } from '../../api/bookings'
import { formatCurrency } from '../../utils/labels'
const rows = ref([])
const busy = ref(false)
const error = ref('')
const page = ref(1)
const pages = ref(1)
async function load(target = 1) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const result = await listBookings(target)
    rows.value = result.rows
    pages.value = result.pages
    page.value = target
  } catch (e) {
    error.value = bookingError(e)
  } finally {
    busy.value = false
  }
}
onMounted(() => load())
</script>
<template>
  <section class="max-w-4xl mx-auto space-y-5">
    <h1 class="page-title">Lịch của tôi</h1>
    <p v-if="busy" role="status">Đang tải lịch…</p>
    <p v-if="error" role="alert">{{ error }} <button class="btn-text" @click="load(page)">Thử lại</button></p>
    <p v-if="!busy && !error && !rows.length">Bạn chưa có lịch. <RouterLink class="btn-text" to="/courts">Tìm sân</RouterLink></p>
    <ul class="space-y-3"><li v-for="row in rows" :key="row.id" class="surface p-4">
      <RouterLink :to="'/my-bookings/' + row.id" class="btn-text font-bold">{{ row.court?.name }} · {{ row.booking_date }}</RouterLink>
      <p>{{ bookingLabel(row.status) }} / {{ bookingLabel(row.payment_status) }} · {{ formatCurrency(row.total_price) }}</p>
    </li></ul>
    <div class="flex justify-between"><button class="btn-text" :disabled="busy || page <= 1" @click="load(page-1)">Trang trước</button><span>{{ page }}/{{ pages }}</span><button class="btn-text" :disabled="busy || page >= pages" @click="load(page+1)">Trang sau</button></div>
  </section>
</template>
