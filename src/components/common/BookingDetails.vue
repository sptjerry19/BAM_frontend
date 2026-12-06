<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { getBooking, changeBooking, bookingLabel, bookingError } from '../../api/bookings'
import { getCourtAvailability } from '../../api'
import { formatCurrency } from '../../utils/labels'
const props = defineProps({ id: { type: String, required: true }, admin: Boolean })
const emit = defineEmits(['updated'])
const order = ref(null)
const error = ref('')
const action = ref('')
const reason = ref('')
const busy = ref(false)
const price = ref(null)
const day = ref('')
const slots = ref([])
const now = ref(Date.now())
let timer
const start = computed(() => order.value && Date.parse(order.value.booking_date+'T'+order.value.slots.map(s => s.start_time).sort()[0]+':00+07:00'))
const changeable = computed(() => order.value?.status === 'confirmed' && order.value.payment_status !== 'paid' && start.value > now.value)
const remaining = computed(() => Math.max(0, Math.ceil((Date.parse(order.value?.hold_expires_at) - now.value) / 1000) || 0))
const total = computed(() => price.value === null ? null : slots.value.reduce((sum, slot) => sum + Math.round(price.value * Number(slot.hours)), 0))
async function load() {
  error.value = ''
  busy.value = true
  order.value = null
  try {
    order.value = await getBooking(props.id)
    day.value = order.value.booking_date
    slots.value = order.value.slots.map(({ court_number, start_time, hours }) => ({ court_number, start_time, hours }))
    price.value = null
    action.value = ''
    reason.value = ''
  } catch (e) {
    error.value = bookingError(e)
  } finally {
    busy.value = false
  }
}
watch(() => props.id, load, { immediate: true })
watch(day, () => { price.value = null })
onMounted(() => { timer = setInterval(() => { now.value = Date.now() }, 1000) })
onUnmounted(() => clearInterval(timer))
async function preview() {
  try {
    price.value = (await getCourtAvailability(order.value.court_id, day.value)).price
  } catch (e) {
    error.value = bookingError(e)
  }
}
async function save() {
  busy.value = true
  error.value = ''
  try {
    const data = { action: action.value, reason: reason.value, revision: order.value.revision }
    if (action.value === 'reschedule') Object.assign(data, { booking_date: day.value, slots: slots.value, expected_total: total.value })
    if (action.value === 'collect') data.expected_total = order.value.total_price
    await changeBooking(props.id, data)
    await load()
    emit('updated')
  } catch (e) {
    error.value = bookingError(e)
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <section class="surface p-5 space-y-4 min-w-0">
    <h2 class="font-bold text-xl">Chi tiết lịch sân</h2>
    <p v-if="busy" role="status">Đang xử lý…</p>
    <p v-if="error" role="alert">{{ error }} <button class="btn-text" @click="load">Tải lại</button></p>
    <template v-if="order">
      <p>{{ order.court?.name }} · {{ order.booking_date }} (giờ Việt Nam)</p>
      <p class="break-all">Mã nhóm {{ order.id }}</p>
      <p>{{ bookingLabel(order.status === 'pending' && !remaining ? 'expired' : order.status) }} · {{ bookingLabel(order.payment_status) }}</p>
      <p v-if="remaining">Còn {{ Math.floor(remaining/60) }} phút {{ remaining%60 }} giây</p>
      <ul><li v-for="slot in order.slots" :key="slot.court_number + ':' + slot.start_time">Sân {{ slot.court_number }} · {{ slot.start_time }} · {{ slot.hours }} giờ</li></ul>
      <strong>{{ formatCurrency(order.total_price) }}</strong>
      <div class="flex gap-3 flex-wrap">
        <button v-if="changeable" class="btn-text" @click="action='cancel'">Hủy lịch</button>
        <button v-if="changeable" class="btn-text" @click="action='reschedule'">Đổi lịch</button>
        <button v-if="admin && order.status === 'confirmed' && order.payment_method === 'venue' && ['venue_due','unverified'].includes(order.payment_status)" class="btn-text" @click="action='collect'">Ghi nhận thu tiền</button>
      </div>
      <form v-if="action" class="space-y-3 border-t pt-4" @submit.prevent="save">
        <template v-if="action === 'reschedule'">
          <p>Đổi lịch cùng cụm sân. Lịch cũ được giữ đến khi yêu cầu mới thành công.</p>
          <label class="block">Ngày mới <input v-model="day" type="date" required class="input-field p-2"></label>
          <fieldset v-for="(slot, index) in slots" :key="index" class="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label>Sân con <input v-model.number="slot.court_number" type="number" min="1" required class="input-field w-full p-2"></label>
            <label>Giờ bắt đầu <input v-model="slot.start_time" type="time" step="1800" required class="input-field w-full p-2"></label>
            <label>Số giờ <input v-model.number="slot.hours" type="number" min="1" max="12" step=".5" required class="input-field w-full p-2"></label>
          </fieldset>
          <button type="button" class="btn-text" @click="preview">Tính lại giá</button>
          <p v-if="total !== null">Tổng mới {{ formatCurrency(total) }}. Chênh lệch {{ formatCurrency(total - order.total_price) }}. Phí đổi 0đ.</p>
        </template>
        <p v-if="action === 'cancel'">Phí hủy 0đ. Lịch chưa thu tiền.</p>
        <p v-if="action === 'collect'">Xác nhận đã nhận đủ {{ formatCurrency(order.total_price) }} tại sân.</p>
        <label class="block">Lý do <input v-model="reason" required maxlength="1000" class="input-field p-2 w-full"></label>
        <button class="btn-primary px-4 py-2 rounded-xl" :disabled="busy || !reason.trim() || (action === 'reschedule' && total === null)">Xác nhận</button>
      </form>
      <details v-if="order.events?.length"><summary>Nhật ký thao tác</summary><ul><li v-for="event in order.events" :key="event.id">{{ event.created_at }} · {{ ({ created: 'Tạo lịch', cancel: 'Hủy', reschedule: 'Đổi giờ', collect: 'Thu tiền', expired: 'Hết hạn' })[event.action] || event.action }} · {{ event.reason }}</li></ul></details>
    </template>
  </section>
</template>
