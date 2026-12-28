<script setup>
import { ref, computed, watch, onMounted, onUnmounted, inject, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { motion } from 'motion-v'
import { getCourt, getCourtAvailability } from '../../api'
import Icon from '../common/Icon.vue'
import Stars from '../common/Stars.vue'
import { formatCurrency, productImageUrl } from '../../utils/labels'
import { writeBookingDraft } from '../../composables/useBookingDraft'
import {
  SLOT_MINUTES,
  GRID_START,
  GRID_END,
  todayISO,
  minutesToLabel,
  slotCount,
  slotToMinutes,
  bookingToSlotRange,
  hourLabels,
  formatBookingDate,
  nowMinutes,
  isWeekendISO,
} from '../../utils/booking'

const route = useRoute()
const router = useRouter()
const requireAuth = inject('requireAuth', null)

const court = ref(null)
const galleryIndex = ref(0)
const courtImages = computed(() => {
  const gallery = Array.isArray(court.value?.images) ? court.value.images : []
  return [...new Set([court.value?.image, ...gallery.map(photo => typeof photo === 'string' ? photo : photo?.url || photo?.image)].filter(Boolean))]
})
const courtServices = computed(() => {
  const list = court.value?.services || court.value?.amenities
  if (!Array.isArray(list)) return []
  return list.map(service => typeof service === 'string' ? { name: service } : service).filter(service => service?.name && service.available !== false)
})
const plannedServices = [
  { name: 'Bãi đỗ xe', icon: 'pin' },
  { name: 'Thuê trang bị', icon: 'racket' },
  { name: 'Nước uống & phụ kiện', icon: 'bag' },
  { name: 'Phòng thay đồ', icon: 'user' },
]
watch(() => court.value?.id, () => { galleryIndex.value = 0 })
function scrollToBooking() {
  document.getElementById('court-booking-timeline')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

const loading = ref(true)
const loadError = ref('')
const date = ref(todayISO())
const availability = ref(null)
const loadingSlots = ref(false)
const pickError = ref('')
const zoomLevels = [26, 34, 44, 56, 68]
const timelineZoom = ref(1)
const timelineScroller = ref(null)
const timelineCellWidth = computed(() => zoomLevels[timelineZoom.value])
const timelineRowHeight = computed(() => Math.round(timelineCellWidth.value * 1.13))
const timelineZoomPercent = computed(() => Math.round(timelineCellWidth.value / zoomLevels[1] * 100))
async function setTimelineZoom(level) {
  const target = Math.max(0, Math.min(zoomLevels.length - 1, level))
  if (target === timelineZoom.value) return
  const previousWidth = timelineCellWidth.value
  const leftSlot = (timelineScroller.value?.scrollLeft || 0) / previousWidth
  onPointerUp()
  timelineZoom.value = target
  await nextTick()
  if (timelineScroller.value) timelineScroller.value.scrollLeft = leftSlot * timelineCellWidth.value
}


const selecting = ref(false)
const activeRow = ref(null)
const ranges = ref({}) // { [row]: { from, to } } inclusive slot indexes

const gridStart = computed(() => availability.value?.grid_start_minutes ?? GRID_START)
const gridEnd = computed(() => availability.value?.grid_end_minutes ?? GRID_END)
const slotSize = computed(() => availability.value?.slot_minutes ?? SLOT_MINUTES)
const columns = computed(() => slotCount(gridStart.value, gridEnd.value, slotSize.value))
const rows = computed(() => Math.max(1, Number(availability.value?.court_count || court.value?.courts || 1)))
const openMin = computed(() => availability.value?.open_minutes ?? 6 * 60)
const closeMin = computed(() => availability.value?.close_minutes ?? 22 * 60)
const minHours = computed(() => Number(availability.value?.min_hours ?? (isWeekendISO(date.value) ? 2 : 1)))
const hours = computed(() => hourLabels(gridStart.value, gridEnd.value))
const closed = computed(() => court.value?.status === 'closed' || availability.value?.status === 'closed')

const bookedRanges = computed(() =>
  (availability.value?.bookings || []).map((b) =>
    bookingToSlotRange(b, gridStart.value, slotSize.value),
  ),
)

const pickedSlots = computed(() =>
  Object.entries(ranges.value)
    .map(([row, r]) => {
      const from = Math.min(r.from, r.to)
      const to = Math.max(r.from, r.to) + 1
      const hours = ((to - from) * slotSize.value) / 60
      return {
        court_number: Number(row),
        from,
        to,
        hours,
        start_time: minutesToLabel(slotToMinutes(from, gridStart.value, slotSize.value)),
        end_time: minutesToLabel(slotToMinutes(to, gridStart.value, slotSize.value)),
        total_price: Math.round((court.value?.price || 0) * hours),
      }
    })
    .sort((a, b) => a.court_number - b.court_number),
)

const selectedTotal = computed(() =>
  pickedSlots.value.reduce((sum, s) => sum + s.total_price, 0),
)

const selectedHoursTotal = computed(() =>
  pickedSlots.value.reduce((sum, s) => sum + s.hours, 0),
)

const pickedSummary = computed(() =>
  pickedSlots.value.map((s) => `Sân ${s.court_number} ${s.start_time}–${s.end_time}`).join(' · '),
)

const minDate = todayISO()

function isPastSlot(index) {
  if (date.value > todayISO()) return false
  if (date.value < todayISO()) return true
  return slotToMinutes(index, gridStart.value, slotSize.value) < nowMinutes()
}

function isBooked(row, index) {
  return bookedRanges.value.some(
    (r) => r.court_number === row && index >= r.from && index < r.to,
  )
}

function isLocked(row, index) {
  if (closed.value) return true
  const start = slotToMinutes(index, gridStart.value, slotSize.value)
  const end = start + slotSize.value
  if (start < openMin.value || end > closeMin.value) return true
  return isPastSlot(index)
}

function cellState(row, index) {
  const r = ranges.value[row]
  if (r) {
    const from = Math.min(r.from, r.to)
    const to = Math.max(r.from, r.to)
    if (index >= from && index <= to) return 'selected'
  }
  if (isBooked(row, index)) return 'booked'
  if (isLocked(row, index)) return 'locked'
  return 'available'
}

function rowRangeFree(row, slotA, slotB) {
  const from = Math.min(slotA, slotB)
  const to = Math.max(slotA, slotB)
  for (let i = from; i <= to; i++) {
    if (isBooked(row, i) || isLocked(row, i)) return false
  }
  return true
}

function setRowRange(row, from, to) {
  ranges.value = { ...ranges.value, [row]: { from, to } }
  pickError.value = ''
}

function clearRow(row) {
  const next = { ...ranges.value }
  delete next[row]
  ranges.value = next
}

function onCellPointerDown(row, index, event) {
  if (isBooked(row, index) || isLocked(row, index)) return
  event.preventDefault()

  const current = ranges.value[row]
  if (current) {
    const from = Math.min(current.from, current.to)
    const to = Math.max(current.from, current.to)
    if (index >= from && index <= to) {
      clearRow(row)
      selecting.value = false
      activeRow.value = null
      return
    }
  }

  if (current && !selecting.value && event.pointerType !== 'mouse') {
    if (!rowRangeFree(row, current.from, index)) return
    setRowRange(row, current.from, index)
    return
  }

  selecting.value = true
  activeRow.value = row
  setRowRange(row, index, index)
}

function onCellPointerEnter(row, index) {
  if (!selecting.value || activeRow.value !== row) return
  const current = ranges.value[row]
  if (!current) return
  if (!rowRangeFree(row, current.from, index)) return
  setRowRange(row, current.from, index)
}

function onGridPointerMove(event) {
  if (!selecting.value || activeRow.value == null) return
  const el = document.elementFromPoint(event.clientX, event.clientY)
  const cell = el?.closest?.('[data-row][data-slot]')
  if (!cell) return
  const row = Number(cell.getAttribute('data-row'))
  const index = Number(cell.getAttribute('data-slot'))
  if (row !== activeRow.value || !Number.isFinite(index)) return
  onCellPointerEnter(row, index)
}

function onPointerUp() {
  selecting.value = false
  activeRow.value = null
}

function cellTitle(row, index) {
  const start = minutesToLabel(slotToMinutes(index, gridStart.value, slotSize.value))
  const end = minutesToLabel(slotToMinutes(index + 1, gridStart.value, slotSize.value))
  const state = cellState(row, index)
  const label = { available: 'Trống', booked: 'Đã đặt', locked: 'Khoá', selected: 'Đang chọn' }[state]
  return `Sân ${row} · ${start}–${end} · ${label}`
}

async function loadCourt() {
  loading.value = true
  loadError.value = ''
  try {
    court.value = await getCourt(route.params.id)
    document.title = court.value?.name ? `${court.value.name} — JBadminton` : 'Đặt sân — JBadminton'
  } catch {
    court.value = null
    loadError.value = 'Không tìm thấy cụm sân'
  } finally {
    loading.value = false
  }
}

async function loadAvailability() {
  if (!route.params.id) return
  loadingSlots.value = true
  ranges.value = {}
  pickError.value = ''
  try {
    availability.value = await getCourtAvailability(route.params.id, date.value)
  } catch {
    availability.value = null
  } finally {
    loadingSlots.value = false
  }
}

function continueToCheckout() {
  if (!court.value || !pickedSlots.value.length) return
  const short = pickedSlots.value.find((s) => s.hours + 0.001 < minHours.value)
  if (short) {
    pickError.value = `Sân ${short.court_number}: chọn tối thiểu ${minHours.value} giờ.`
    return
  }
  writeBookingDraft({
    court_id: court.value.id,
    court_name: court.value.name,
    court_address: court.value.address,
    booking_date: date.value,
    price_per_hour: court.value.price,
    total_price: selectedTotal.value,
    min_hours: minHours.value,
    slots: pickedSlots.value.map((s) => ({
      court_number: s.court_number,
      start_time: s.start_time,
      end_time: s.end_time,
      hours: s.hours,
      total_price: s.total_price,
    })),
  })
  const path = `/courts/${court.value.id}/checkout`
  if (requireAuth && !requireAuth(path)) return
  router.push({ name: 'court-booking-checkout', params: { id: String(court.value.id) } })
}

watch(date, () => {
  loadAvailability()
})

watch(
  () => route.params.id,
  async (id) => {
    if (!id) return
    await loadCourt()
    await loadAvailability()
  },
)

onMounted(async () => {
  window.addEventListener('pointerup', onPointerUp)
  await loadCourt()
  await loadAvailability()
})

onUnmounted(() => {
  window.removeEventListener('pointerup', onPointerUp)
})
</script>

<template>
  <div class="court-book pb-40">
    <div v-if="loading" class="shell pt-10 space-y-4">
      <div class="skeleton h-8 w-40" />
      <div class="skeleton h-14 w-2/3" />
      <div class="skeleton h-64 w-full" />
    </div>

    <div v-else-if="!court" class="shell py-16 text-center">
      <p class="eyebrow">Đặt sân</p>
      <h1 class="page-title mt-2">{{ loadError || 'Không tìm thấy sân' }}</h1>
      <button type="button" class="btn-primary mt-8 px-6 py-3 rounded-2xl text-[14px]" @click="router.push({ name: 'courts' })">
        Về danh sách sân
      </button>
    </div>

    <template v-else>
      <header class="relative overflow-hidden min-h-[220px] sm:min-h-[280px] flex items-end">
        <img
          :src="productImageUrl(court.image, { w: 1600, h: 900 })"
          :alt="court.name"
          class="absolute inset-0 w-full h-full object-cover"
        />
        <div
          class="absolute inset-0"
          style="background: linear-gradient(180deg, rgba(0,0,0,0.2) 0%, rgba(0,0,0,0.78) 100%)"
        />
        <div class="shell relative z-10 w-full pb-8 pt-20 text-white">
          <button type="button" class="inline-flex items-center gap-2 text-[13px] font-semibold opacity-85 hover:opacity-100" @click="router.push({ name: 'courts' })">
            <span class="inline-flex rotate-180" aria-hidden="true"><Icon name="arrowRight" :size="16" /></span>
            Danh sách sân
          </button>
          <p class="mt-5 text-[11px] uppercase tracking-[0.16em] opacity-80">
            {{ court.district }} · {{ court.courts }} mặt sân · {{ court.hours }}
          </p>
          <h1 class="font-heading font-extrabold mt-3 text-[clamp(28px,5vw,48px)] leading-[1.05] tracking-tight">
            {{ court.name }}
          </h1>
          <div class="mt-4 flex flex-wrap items-center gap-3 text-[13px] opacity-90">
            <Stars :rating="court.rating" />
            <span>{{ formatCurrency(court.price) }}/giờ</span>
            <span>{{ court.surfaces }}</span>
          </div>
        </div>
      </header>

      <div id="court-booking-timeline" class="shell booking-primary">
        <div class="flex flex-wrap items-end justify-between gap-4 mb-5">
          <div>
            <p class="eyebrow">Bước 1 / 2</p>
            <h2 class="page-title mt-2 text-[clamp(28px,4vw,42px)]">Chọn khung giờ</h2>

          </div>
          <label class="flex items-center gap-2 text-[13px]" style="color: var(--text-2)">
            Ngày
            <input
              v-model="date"
              type="date"
              class="input-field rounded-xl px-3 py-2 text-[14px] mono"
              :min="minDate"
            />
          </label>
        </div>

        <div class="flex flex-wrap items-center gap-x-4 gap-y-2 text-[12.5px] mb-4" style="color: var(--text-2)">
          <span class="inline-flex items-center gap-1.5"><i class="tl-swatch is-free" /> Trống</span>
          <span class="inline-flex items-center gap-1.5"><i class="tl-swatch is-booked" /> Đã đặt</span>
          <span class="inline-flex items-center gap-1.5"><i class="tl-swatch is-locked" /> Khoá</span>
          <span class="inline-flex items-center gap-1.5"><i class="tl-swatch is-selected" /> Đang chọn</span>
          <a href="#court-info" class="btn-text text-[12.5px] ml-auto">Xem sân &amp; bảng giá</a>
        </div>



        <div class="timeline-toolbar">
          <span class="timeline-toolbar-label"><Icon name="clock" :size="18" /> Lịch đặt sân</span>
          <div class="timeline-zoom" role="group" aria-label="Thu phóng lịch đặt sân">
            <button type="button" aria-label="Thu nhỏ lịch" title="Thu nhỏ" :disabled="timelineZoom === 0" @click="setTimelineZoom(timelineZoom-1)">−</button>
            <button type="button" class="timeline-zoom-value" aria-label="Đặt lại mức thu phóng" title="Đặt lại 100%" @click="setTimelineZoom(1)">{{ timelineZoomPercent }}%</button>
            <button type="button" aria-label="Phóng to lịch" title="Phóng to" :disabled="timelineZoom === zoomLevels.length-1" @click="setTimelineZoom(timelineZoom+1)">+</button>
          </div>
        </div>
        <div class="surface overflow-hidden">
          <div v-if="loadingSlots" class="p-10 text-center text-sm" style="color: var(--text-3)">Đang tải lịch sân...</div>
          <div v-else ref="timelineScroller" class="timeline-scroll" @pointerup="onPointerUp" @pointermove="onGridPointerMove" @pointercancel="onPointerUp">
            <div
              class="timeline"
              :style="{ '--cols': columns, '--col-w': timelineCellWidth + 'px', '--row-h': timelineRowHeight + 'px', '--hour-font': (timelineZoom >= 3 ? 14 : 12) + 'px' }"
            >
              <div class="timeline__corner" />
              <div
                v-for="label in hours"
                :key="label"
                class="timeline__hour mono"
              >
                {{ label.replace(':00', 'h') }}
              </div>

              <template v-for="row in rows" :key="row">
                <div class="timeline__row-label mono">Sân {{ row }}</div>
                <button
                  v-for="i in columns"
                  :key="`${row}-${i - 1}`"
                  type="button"
                  class="timeline__cell"
                  :class="`is-${cellState(row, i - 1)}`"
                  :title="cellTitle(row, i - 1)"
                  :data-row="row"
                  :data-slot="i - 1"
                  :aria-pressed="cellState(row, i - 1) === 'selected'"
                  @pointerdown.prevent="onCellPointerDown(row, i - 1, $event)"
                  @pointerenter="onCellPointerEnter(row, i - 1)"
                />
              </template>
            </div>
          </div>
        </div>

        <div class="booking-guidance">
          <p class="booking-help lede text-[14.5px]">
              Kéo trên từng hàng để chọn giờ cho sân đó. Có thể chọn nhiều sân, mỗi sân một khung giờ khác nhau.
              Bấm lại phần đã chọn để bỏ. Cuối tuần tối thiểu {{ minHours }} giờ / sân.
            </p>
          <p class="text-[12.5px] mt-2" style="color: var(--text-3)">
          {{ formatBookingDate(date) }} · Mở cửa {{ court.hours }}.
          Không hoàn tiền khi huỷ. Liên hệ {{ court.phone || 'hotline sân' }} nếu cần đổi giờ.
        </p>
        </div>
      </div>

      <section id="court-info" class="shell court-overview">
        <div class="court-overview-heading">
          <div>
            <p class="eyebrow">KHÁM PHÁ SÂN</p>
            <h2 class="court-section-title">Hình ảnh sân</h2>
            <p class="court-muted">Xem không gian trước khi chọn giờ chơi.</p>
          </div>
          <span v-if="courtImages.length" class="court-photo-count">{{ courtImages.length }} ảnh</span>
        </div>
        <div class="court-overview-grid">
          <div class="court-gallery">
            <div v-if="courtImages.length" class="court-gallery-main">
              <img :src="productImageUrl(courtImages[galleryIndex] || courtImages[0], { w: 1400, h: 900 })" :alt="court.name" decoding="async" />
              <span class="court-gallery-badge">{{ galleryIndex + 1 }} / {{ courtImages.length }}</span>
            </div>
            <div v-else class="court-gallery-main court-gallery-empty"><Icon name="racket" :size="44" /><span>Hình ảnh đang được cập nhật</span></div>
            <div v-if="courtImages.length > 1" class="court-thumbnails">
              <button v-for="(photo,i) in courtImages" :key="photo" type="button" :class="{active:galleryIndex===i}" :aria-label="'Xem ảnh '+(i+1)" :aria-pressed="galleryIndex===i" @click="galleryIndex=i">
                <img :src="productImageUrl(photo, { w: 240, h: 160 })" :alt="'Ảnh '+(i+1)" loading="lazy" />
              </button>
            </div>
            <p v-else-if="courtImages.length === 1" class="court-gallery-caption">Ảnh đại diện sân · Thư viện ảnh sẽ được cập nhật thêm.</p>
          </div>
          <aside class="court-facts">
            <p class="eyebrow">THÔNG TIN SÂN</p>
            <h2 class="court-section-title">Sẵn sàng vào sân.</h2>
            <div class="court-fact-grid">
              <div class="court-fact"><Icon name="racket" :size="22" /><span>Số mặt sân</span><strong>{{ court.courts }}</strong></div>
              <div class="court-fact"><Icon name="clock" :size="22" /><span>Giờ mở cửa</span><strong>{{ court.hours || 'Chưa cập nhật' }}</strong></div>
              <div class="court-fact"><Icon name="check" :size="22" /><span>Loại mặt sân</span><strong>{{ court.surfaces || 'Chưa cập nhật' }}</strong></div>
              <div class="court-fact"><Icon name="bag" :size="22" /><span>Giá / giờ</span><strong>{{ formatCurrency(court.price) }}</strong></div>
            </div>
            <div class="court-address"><Icon name="pin" :size="20" /><div><span>Địa chỉ</span><strong>{{ court.address }}</strong></div></div>
            <div class="court-address"><Icon name="user" :size="20" /><div><span>Liên hệ</span><strong>{{ court.phone || 'Chưa cập nhật' }}</strong></div></div>
            <button type="button" class="btn-primary court-book-cta" @click="scrollToBooking">Chọn khung giờ <Icon name="arrowRight" :size="17" /></button>
          </aside>
        </div>
        <section class="court-services">
          <div class="court-overview-heading">
            <div><p class="eyebrow">TIỆN ÍCH</p><h2 class="court-section-title">Dịch vụ tại sân</h2></div>
            <p v-if="!courtServices.length" class="court-muted">Thông tin đang được cập nhật</p>
          </div>
          <div v-if="courtServices.length" class="court-services-grid">
            <div v-for="(service,i) in courtServices" :key="i" class="court-service"><Icon name="check" :size="24" /><strong>{{ service.name }}</strong><span v-if="service.description">{{ service.description }}</span></div>
          </div>
          <div v-else class="court-services-grid">
            <div v-for="service in plannedServices" :key="service.name" class="court-service is-unconfirmed"><Icon :name="service.icon" :size="24" /><strong>{{ service.name }}</strong><span>Chưa cập nhật</span></div>
          </div>
        </section>
      </section>

      <div class="timeline-bar">
        <div class="shell flex flex-wrap items-center gap-3 py-5 sm:py-6">
          <div class="min-w-0 flex-1">
            <p v-if="pickedSlots.length" class="text-[13.5px] font-semibold truncate" :title="pickedSummary">
              {{ pickedSlots.length }} sân · {{ selectedHoursTotal }} giờ · {{ pickedSummary }}
            </p>
            <p v-else class="text-[13.5px]" style="color: var(--text-3)">Chưa chọn khung giờ</p>
            <p v-if="pickError" class="text-[12.5px] mt-0.5" style="color: #f87171">{{ pickError }}</p>
          </div>
          <div v-if="pickedSlots.length" class="mono text-[16px] font-semibold" style="color: var(--accent)">
            {{ formatCurrency(selectedTotal) }}
          </div>
          <button
            type="button"
            class="btn-primary rounded-xl px-5 py-3 text-[14px] font-semibold disabled:opacity-35"
            :disabled="!pickedSlots.length || closed"
            @click="continueToCheckout"
          >
            Tiếp tục thanh toán
          </button>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.booking-primary{padding-top:32px;padding-bottom:24px}
.booking-guidance{margin-top:16px}
.booking-help{max-width:none}
@media(max-width:760px){.booking-primary{padding-top:22px}.court-book > header{min-height:180px}.court-book > header > .shell{padding-top:30px;padding-bottom:20px}}
.court-overview{padding-top:38px;padding-bottom:28px;border-top:1px solid var(--line);scroll-margin-top:112px}
.court-overview-heading{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin-bottom:18px}
.court-section-title{font-size:clamp(22px,3vw,34px);font-weight:850;letter-spacing:-.04em;line-height:1.12;margin:7px 0}
.court-muted{font-size:13px;color:var(--text-2);line-height:1.5}
.court-photo-count{font-size:12px;color:var(--text-2);border:1px solid var(--line);border-radius:999px;padding:6px 12px;white-space:nowrap}
.court-overview-grid{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:20px}
.court-gallery{min-width:0}
.court-gallery-main{position:relative;aspect-ratio:16/9;overflow:hidden;border-radius:20px;background:var(--bg-2);border:1px solid var(--line)}
.court-gallery-main img{width:100%;height:100%;object-fit:cover}
.court-gallery-badge{position:absolute;bottom:12px;right:12px;color:#fff;background:rgba(0,0,0,.65);padding:7px 12px;border-radius:999px;font-size:12px;backdrop-filter:blur(6px)}
.court-gallery-empty{display:flex;align-items:center;justify-content:center;flex-direction:column;gap:9px;color:var(--text-2)}
.court-thumbnails{display:flex;gap:8px;overflow-x:auto;margin-top:10px}
.court-thumbnails button{flex:none;width:90px;aspect-ratio:1.4;border:2px solid transparent;border-radius:10px;overflow:hidden;cursor:pointer}
.court-thumbnails button.active{border-color:var(--accent)}
.court-thumbnails img{width:100%;height:100%;object-fit:cover}
.court-gallery-caption{font-size:12px;color:var(--text-2);margin:10px 0}
.court-facts{background:var(--bg-1);border:1px solid var(--line);border-radius:20px;padding:24px;display:flex;flex-direction:column;gap:14px}
.court-fact-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.court-fact{padding:13px;border-radius:12px;background:var(--bg-2);display:flex;flex-direction:column;gap:5px;min-width:0}
.court-fact span,.court-address span{font-size:11px;color:var(--text-2)}
.court-fact strong,.court-address strong{font-size:14px;font-weight:700;overflow-wrap:anywhere}
.court-address{display:flex;gap:10px;align-items:center;color:var(--text)}
.court-address div{display:flex;flex-direction:column;gap:4px}
.court-book-cta{display:flex;align-items:center;justify-content:center;gap:9px;padding:12px 18px;margin-top:auto;cursor:pointer}
.court-services{margin-top:30px}
.court-services-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.court-service{border:1px solid var(--line);border-radius:16px;padding:18px;background:var(--bg-1);display:flex;flex-direction:column;gap:7px;min-width:0;font-size:14px}
.court-service span{font-size:11px;color:var(--text-2)}
.court-service.is-unconfirmed svg{opacity:.65}
#court-booking-timeline{scroll-margin-top:112px}
@media(max-width:760px){.court-overview{padding-top:24px}.court-overview-grid{grid-template-columns:1fr}.court-facts{padding:18px}.court-services-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.court-services{margin-top:24px}.court-service{padding:14px}.court-overview-heading{align-items:flex-start}}

.tl-swatch {
  width: 12px;
  height: 12px;
  border-radius: 3px;
  border: 1px solid var(--line);
  display: inline-block;
}
.tl-swatch.is-free { background: var(--bg); }
.tl-swatch.is-booked { background: #ef4444; border-color: #ef4444; }
.tl-swatch.is-locked { background: var(--bg-3); }
.tl-swatch.is-selected { background: var(--accent); border-color: var(--accent); }

.timeline-scroll {
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}

.timeline {
  display: grid;
  grid-template-columns: 64px repeat(var(--cols), var(--col-w));
  min-width: max-content;
  user-select: none;
}

.timeline__corner {
  position: sticky;
  left: 0;
  z-index: 2;
  background: var(--bg-2);
  border-bottom: 1px solid var(--line);
  border-right: 1px solid var(--line);
}

.timeline__hour {
  grid-column: span 2;
  font-size: 10px;
  color: var(--text-3);
  padding: 8px 0 6px 4px;
  border-bottom: 1px solid var(--line);
  border-right: 1px solid var(--line);
}

.timeline__row-label {
  position: sticky;
  left: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  padding: 0 8px;
  font-size: 11px;
  color: var(--text-2);
  background: var(--bg-1);
  border-right: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
}

.timeline__cell {
  height: 28px;
  border-right: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
  background: var(--bg);
  touch-action: none;
}
.timeline__cell.is-available:hover { background: var(--accent-soft); }
.timeline__cell.is-booked { background: #ef4444; cursor: not-allowed; }
.timeline__cell.is-locked { background: var(--bg-3); cursor: not-allowed; }
.timeline__cell.is-selected { background: var(--accent); }

.timeline-bar {
  margin-top: 40px;
  position: sticky;
  bottom: 0;
  z-index: var(--z-sticky);
  background: var(--nav-bg);
  border-top: 1px solid var(--line);
  backdrop-filter: blur(16px);
}

@media (max-width: 767px) {
  .timeline-bar {
    bottom: 64px;
  }
}
.timeline-toolbar{display:flex;justify-content:space-between;align-items:center;gap:12px;margin:18px 0 12px}
.timeline-toolbar-label{display:flex;gap:8px;align-items:center;font-size:14px;font-weight:650}
.timeline-zoom{display:flex;align-items:center;padding:3px;border:1px solid var(--line);border-radius:999px;background:var(--bg-1);gap:3px;flex-shrink:0}
.timeline-zoom button{display:grid;place-items:center;width:38px;height:34px;border-radius:999px;font-size:22px;line-height:1;cursor:pointer;transition:background .15s}
.timeline-zoom button:hover:not(:disabled){background:var(--accent-soft)}
.timeline-zoom button:disabled{opacity:.35;cursor:not-allowed}
.timeline-zoom button.timeline-zoom-value{width:59px;font-size:13px;font-weight:650}
.timeline-zoom button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.timeline__cell{height:var(--row-h,38px)}
.timeline__hour{font-size:var(--hour-font,12px)}
.timeline__row-label{font-size:var(--hour-font,12px)}
</style>
