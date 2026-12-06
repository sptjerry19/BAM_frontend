<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { getCourts } from '../../api'
import { bookingCalendar, bookingLabel, bookingError, closeCourt, liftClosure, placeBooking } from '../../api/bookings'
import BookingDetails from '../common/BookingDetails.vue'
const courts = ref([])
const filters = ref({ court_id: '', booking_date: new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh', year:'numeric', month:'2-digit', day:'2-digit' }).format(new Date()), days:1 })
const result = ref(null)
const selected = ref('')
const search = ref('')
const page = ref(1)
const error = ref('')
const busy = ref(false)
const mode = ref('')
const form = ref({ court_number:1, start_time:'10:00', hours:2, reason:'', member_id:null, customer_name:'', customer_phone:'', customer_email:'' })
const liftId = ref(null)
const liftReason = ref('')
let timer
const rows = computed(() => {
  const term = search.value.toLowerCase().trim()
  return (result.value?.bookings?.data || []).filter(row => !term || [row.id, row.bookings[0]?.customer_name, row.bookings[0]?.customer_phone].some(value => String(value || '').toLowerCase().includes(term)))
})
function clock(minutes) {
  return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0')
}
async function load(target=page.value) {
  if (busy.value || !filters.value.court_id) return
  busy.value = true
  error.value = ''
  try {
    result.value = await bookingCalendar({ ...filters.value, page:target })
    page.value = target
  } catch (e) {
    error.value = bookingError(e)
  } finally {
    busy.value = false
  }
}
async function submit() {
  if (busy.value) return
  error.value = ''
  busy.value = true
  try {
    const { court_number, start_time, hours, reason, ...contact } = form.value
    const { court_id, booking_date } = filters.value
    if (mode.value === 'closure') await closeCourt({ court_id, booking_date, court_number, start_time, hours, reason })
    else {
      const booking = await placeBooking({ ...contact, court_id, booking_date, slots:[{court_number,start_time,hours}], reason, payment_method:'venue', request_key:crypto.randomUUID() })
      selected.value = booking.id
    }
    mode.value = ''
  } catch (e) {
    error.value = bookingError(e)
  } finally {
    busy.value = false
  }
  if (!error.value) await load()
}
async function lift() {
  try {
    await liftClosure(liftId.value, liftReason.value)
    liftId.value = null
    liftReason.value = ''
    await load()
  } catch (e) {
    error.value = bookingError(e)
  }
}
onMounted(async () => {
  try {
    const first = await getCourts({per_page:100})
    courts.value = first.data
    for (let current = 2; current <= (first.pagination?.last_page || 1); current++) {
      courts.value.push(...(await getCourts({per_page:100,page:current})).data)
    }
    filters.value.court_id = courts.value[0]?.id || ''
    await load()
    timer=setInterval(() => { if (!document.hidden && !mode.value && !liftId.value) load() },30000)
  } catch (e) {
    error.value = bookingError(e)
  }
})
onUnmounted(() => clearInterval(timer))
</script>
<template>
  <section class="space-y-5">
    <h1 class="text-3xl font-bold">Lịch quản trị sân</h1>
    <form class="surface p-4 flex flex-wrap gap-3 items-end" @submit.prevent="load(1)">
      <label>Cụm sân <select v-model="filters.court_id" required class="input-field block p-2"><option v-for="court in courts" :key="court.id" :value="court.id">{{ court.name }}</option></select></label>
      <label>Ngày bắt đầu <input v-model="filters.booking_date" required type="date" class="input-field block p-2"></label>
      <label>Khung lịch <select v-model.number="filters.days" class="input-field block p-2"><option :value="1">Ngày</option><option :value="7">Tuần (7 ngày)</option></select></label>
      <button class="btn-primary rounded-xl p-3" :disabled="busy">Tải lịch</button>
    </form>
    <p v-if="busy" role="status">Đang cập nhật…</p>
    <p v-if="error" role="alert" class="text-red-500">{{ error }}</p>
    <div class="flex flex-wrap gap-3">
      <button class="btn-text" @click="mode='booking'">Đặt hộ thành viên</button>
      <button class="btn-text" @click="mode='closure'">Khóa bảo trì</button>
      <label>Tìm trong trang hiện tại <input v-model="search" placeholder="Mã lịch, tên hoặc điện thoại" class="input-field p-2 rounded-xl"></label>
    </div>
    <form v-if="mode" class="surface p-4 grid sm:grid-cols-2 gap-3" @submit.prevent="submit">
      <h2 class="font-bold sm:col-span-2">{{ mode === 'closure' ? 'Khóa giờ bảo trì' : 'Đặt hộ thành viên' }} · {{ filters.booking_date }}</h2>
      <label>Sân con <input v-model.number="form.court_number" type="number" min="1" required class="input-field block w-full p-2"></label>
      <label>Giờ bắt đầu <input v-model="form.start_time" type="time" step="1800" required class="input-field block w-full p-2"></label>
      <label>Số giờ <input v-model.number="form.hours" type="number" step=".5" min=".5" :max="mode==='closure'?24:12" required class="input-field block w-full p-2"></label>
      <template v-if="mode==='booking'">
        <label>Mã thành viên <input v-model.number="form.member_id" type="number" min="1" required class="input-field block w-full p-2"></label>
        <label>Tên khách <input v-model="form.customer_name" required class="input-field block w-full p-2"></label>
        <label>Điện thoại <input v-model="form.customer_phone" required class="input-field block w-full p-2"></label>
        <label>Email <input v-model="form.customer_email" type="email" required class="input-field block w-full p-2"></label>
      </template>
      <label>Lý do <input v-model="form.reason" required maxlength="1000" class="input-field block w-full p-2"></label>
      <div class="flex gap-3"><button class="btn-primary p-3 rounded-xl" :disabled="busy">Lưu lịch</button><button type="button" class="btn-text" @click="mode=''">Đóng</button></div>
    </form>
    <div class="grid xl:grid-cols-2 gap-4 min-w-0">
      <div class="space-y-4 min-w-0">
        <p v-if="!busy && !rows.length">Không có lịch phù hợp.</p>
        <button v-for="row in rows" :key="row.id" class="surface text-left block p-4 w-full" @click="selected=row.id">
          <strong>{{ row.booking_date }} · {{ row.bookings[0]?.customer_name || 'Thành viên' }}</strong>
          <p>{{ row.slots.map(s=>'Sân '+s.court_number+' '+s.start_time).join(', ') }}</p>
          <p>{{ bookingLabel(row.status) }} · {{ bookingLabel(row.payment_status) }}</p>
        </button>
        <div class="flex justify-between"><button class="btn-text" :disabled="busy||page<=1" @click="load(page-1)">Trang trước</button><span>{{ page }}/{{ result?.bookings?.last_page || 1 }}</span><button class="btn-text" :disabled="busy||page>=(result?.bookings?.last_page||1)" @click="load(page+1)">Trang sau</button></div>
        <div class="surface p-4 space-y-3"><h2 class="font-bold">Khóa bảo trì đang áp dụng</h2><p v-if="!result?.closures?.length">Không có khóa trong khoảng này.</p>
          <div v-for="closure in result?.closures" :key="closure.id">
            <p>{{ closure.booking_date }} · Sân {{ closure.court_number }} · {{ clock(closure.start_minute) }}–{{ clock(closure.end_minute) }} · {{ closure.reason }}</p>
            <button class="btn-text" @click="liftId=closure.id">Gỡ khóa</button>
          </div>
          <form v-if="liftId" class="space-y-2" @submit.prevent="lift"><label>Lý do gỡ <input v-model="liftReason" required maxlength="1000" class="input-field p-2"></label><button class="btn-primary p-2 rounded-xl">Xác nhận gỡ</button></form>
        </div>
      </div>
      <BookingDetails v-if="selected" :id="selected" admin @updated="load()" />
    </div>
  </section>
</template>
