<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { AnimatePresence } from 'motion-v'
import { getOrders, updateOrderStatus } from '../../api'
import { paymentLabel } from '../../composables/useCheckout'
import { usePendingOrders } from '../../composables/usePendingOrders'
import { formatCurrency } from '../../utils/labels'
import Modal from '../common/Modal.vue'

/** `next` are the changes the server allows (Order::TRANSITIONS), with the words for the button. */
const statuses = {
  pending: {
    label: 'Chờ xác nhận',
    color: '#ca8a04',
    next: { confirmed: 'Xác nhận đơn', paid: 'Đã nhận tiền', cancelled: 'Hủy đơn' },
  },
  confirmed: {
    label: 'Đã xác nhận',
    color: '#3b82f6',
    next: { shipped: 'Đã giao hàng', paid: 'Đã nhận tiền', cancelled: 'Hủy đơn' },
  },
  paid: {
    label: 'Đã thanh toán',
    color: '#8b5cf6',
    next: { shipped: 'Đã giao hàng', cancelled: 'Hủy đơn' },
  },
  shipped: { label: 'Đã giao', color: '#16a34a', next: { cancelled: 'Khách không nhận, hủy đơn' } },
  cancelled: { label: 'Đã hủy', color: '#ef4444', next: { confirmed: 'Khôi phục đơn' } },
}
const filters = [
  { value: 'pending', label: statuses.pending.label },
  { value: '', label: 'Tất cả' },
  ...Object.entries(statuses).filter(([value]) => value !== 'pending').map(([value, { label }]) => ({ value, label })),
]

const { pendingOrders, refreshPendingOrders } = usePendingOrders()
const orders = ref([])
const pagination = ref(null)
const loading = ref(true)
const loadError = ref('')
const status = ref('pending')
const search = ref('')
const page = ref(1)
const selected = ref(null)
const note = ref('')
const acting = ref(false)
const actionError = ref('')

const lastPage = computed(() => pagination.value?.last_page ?? 1)

let latest = 0
async function load() {
  const request = ++latest
  loading.value = true
  loadError.value = ''
  try {
    const result = await getOrders({
      status: status.value || undefined,
      search: search.value.trim() || undefined,
      page: page.value,
    })
    // A slow answer to an earlier search must not replace the newer one.
    if (request !== latest) return
    orders.value = result.data
    pagination.value = result.pagination
    // The last order of the last page was just moved to another status.
    if (!result.data.length && page.value > 1) page.value = lastPage.value
  } catch (err) {
    if (request === latest) loadError.value = apiError(err, 'Không tải được đơn hàng. Thử lại.')
  } finally {
    if (request === latest) loading.value = false
  }
}

function reload() {
  if (page.value === 1) load()
  else page.value = 1
}

let typing
watch(status, reload)
watch(page, load)
watch(search, () => {
  clearTimeout(typing)
  typing = setTimeout(reload, 300)
})
onMounted(load)
onUnmounted(() => clearTimeout(typing))

function apiError(err, fallback) {
  const fields = Object.values(err?.api?.errors || {}).flat()
  return fields[0] || err?.api?.message || fallback
}

function open(order) {
  selected.value = order
  note.value = ''
  actionError.value = ''
}

async function change(to) {
  if (acting.value) return
  const order = selected.value
  if (to === 'cancelled' && !confirm(`Hủy đơn #${order.id} của ${order.customer_name || 'khách'}?`)) return
  acting.value = true
  actionError.value = ''
  try {
    selected.value = await updateOrderStatus(order.id, to, note.value.trim() || null)
    note.value = ''
    await Promise.all([load(), refreshPendingOrders()])
  } catch (err) {
    actionError.value = apiError(err, 'Không thực hiện được. Thử lại.')
  } finally {
    acting.value = false
  }
}

const pieces = (order) => (order.items || []).reduce((sum, item) => sum + item.qty, 0)
const when = (time) => (time ? new Date(time).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '')
</script>

<template>
  <div class="admin-page">
    <header class="admin-page__head">
      <p class="eyebrow">Cửa hàng</p>
      <h1 class="page-title mt-2">Đơn hàng</h1>
      <p class="lede mt-3">
        Đơn chưa xác nhận sẽ tự hủy khi hết hạn giữ hàng, và hàng được trả về kho.
      </p>
    </header>

    <input
      v-model="search"
      type="search"
      class="input-field w-full rounded-xl px-4 py-3 text-[14px] mb-5"
      placeholder="Tìm theo mã đơn, tên, email, SĐT..."
      aria-label="Tìm đơn hàng"
    />

    <div class="flex flex-wrap gap-2 mb-6" role="tablist" aria-label="Lọc trạng thái đơn">
      <button
        v-for="filter in filters"
        :key="filter.value"
        type="button"
        role="tab"
        class="admin-chip"
        :class="{ 'is-active': status === filter.value }"
        :aria-selected="status === filter.value"
        @click="status = filter.value"
      >
        {{ filter.label }}<template v-if="filter.value === 'pending' && pendingOrders"> ({{ pendingOrders }})</template>
      </button>
    </div>

    <p v-if="loadError" role="alert" class="surface p-5 text-[14px]" style="color: #ef4444">
      {{ loadError }}
      <button type="button" class="btn-text ml-2" @click="load">Tải lại</button>
    </p>
    <div v-else-if="loading && !orders.length" class="space-y-3">
      <div v-for="i in 5" :key="i" class="surface h-20 shimmer" />
    </div>
    <p v-else-if="!orders.length" class="surface p-6 text-[14px]" style="color: var(--text-2)">Không có đơn nào.</p>

    <ul v-else class="space-y-3" :aria-busy="loading">
      <li v-for="order in orders" :key="order.id">
        <button
          type="button"
          class="surface admin-row w-full p-4 sm:p-5 text-left flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5"
          @click="open(order)"
        >
          <span class="flex-1 min-w-0">
            <span class="flex items-center gap-2 flex-wrap">
              <span class="mono font-bold text-[14px]">#{{ order.id }}</span>
              <span class="font-semibold text-[15px] truncate">{{ order.customer_name || 'Khách' }}</span>
              <span class="admin-badge" :style="{ color: statuses[order.status]?.color }">
                {{ statuses[order.status]?.label || order.status }}
              </span>
            </span>
            <span class="block text-[12.5px] mt-1.5" style="color: var(--text-3)">
              {{ when(order.created_at) }} · {{ pieces(order) }} món · {{ paymentLabel(order.payment_method) }}
              <template v-if="order.hold_until"> · giữ hàng đến {{ when(order.hold_until) }}</template>
            </span>
          </span>
          <span class="mono font-bold text-[15px]">{{ formatCurrency(order.total) }}</span>
        </button>
      </li>
    </ul>

    <nav v-if="lastPage > 1 && !loadError" class="flex items-center justify-between mt-6 text-[14px]" aria-label="Trang">
      <button type="button" class="btn-ghost rounded-xl px-4 py-2.5 disabled:opacity-40" :disabled="page <= 1 || loading" @click="page--">
        Trước
      </button>
      <span class="mono">{{ page }} / {{ lastPage }}</span>
      <button type="button" class="btn-ghost rounded-xl px-4 py-2.5 disabled:opacity-40" :disabled="page >= lastPage || loading" @click="page++">
        Sau
      </button>
    </nav>

    <AnimatePresence>
      <Modal v-if="selected" :title="`Đơn #${selected.id}`" wide @close="selected = null">
        <div class="space-y-5 text-[14px]">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="admin-badge" :style="{ color: statuses[selected.status]?.color }">
              {{ statuses[selected.status]?.label || selected.status }}
            </span>
            <span class="text-[12.5px]" style="color: var(--text-3)">
              Đặt lúc {{ when(selected.created_at) }}
              <template v-if="selected.hold_until"> · giữ hàng đến {{ when(selected.hold_until) }}</template>
              <template v-if="selected.status_changed_at"> · cập nhật {{ when(selected.status_changed_at) }}</template>
            </span>
          </div>
          <p v-if="selected.status_note" class="rounded-xl p-3" style="background: var(--bg-2)">
            {{ selected.status_note }}
          </p>

          <div class="grid sm:grid-cols-2 gap-4">
            <div>
              <div class="admin-label mb-1">Khách hàng</div>
              <div class="font-semibold">{{ selected.customer_name || 'Khách' }}</div>
              <a v-if="selected.customer_phone" :href="`tel:${selected.customer_phone}`" class="block underline">{{ selected.customer_phone }}</a>
              <a v-if="selected.customer_email" :href="`mailto:${selected.customer_email}`" class="block underline break-all">{{ selected.customer_email }}</a>
            </div>
            <div>
              <div class="admin-label mb-1">Giao tới</div>
              <div class="break-words">{{ selected.shipping_address || 'Không có địa chỉ' }}</div>
              <div v-if="selected.note" class="mt-1 break-words" style="color: var(--text-2)">Ghi chú: {{ selected.note }}</div>
            </div>
          </div>

          <div>
            <div class="admin-label mb-2">Sản phẩm</div>
            <ul class="space-y-2">
              <li v-for="item in selected.items" :key="item.product_id" class="flex justify-between gap-4">
                <span class="min-w-0 break-words">{{ item.name || `Sản phẩm #${item.product_id}` }} × {{ item.qty }}</span>
                <span class="mono shrink-0">{{ formatCurrency(item.price * item.qty) }}</span>
              </li>
            </ul>
            <div class="flex justify-between gap-4 mt-3 pt-3 font-bold" style="border-top: 1px solid var(--line)">
              <span>{{ paymentLabel(selected.payment_method) }}</span>
              <span class="mono">{{ formatCurrency(selected.total) }}</span>
            </div>
          </div>

          <label class="block">
            <span class="admin-label">Ghi chú nội bộ cho lần cập nhật này (không bắt buộc)</span>
            <input v-model="note" maxlength="500" class="input-field w-full rounded-xl px-4 py-3 mt-2" />
          </label>

          <p v-if="actionError" role="alert" style="color: #ef4444">{{ actionError }}</p>

          <div class="flex flex-col sm:flex-row gap-3">
            <button
              v-for="(label, to) in statuses[selected.status]?.next"
              :key="to"
              type="button"
              class="flex-1 rounded-xl py-3 px-4 font-semibold disabled:opacity-40"
              :class="to === 'cancelled' ? 'order-cancel' : 'btn-ghost'"
              :disabled="acting"
              @click="change(to)"
            >
              {{ label }}
            </button>
          </div>
        </div>
      </Modal>
    </AnimatePresence>
  </div>
</template>

<style scoped>
.order-cancel {
  background: rgba(239, 68, 68, 0.08);
  color: #ef4444;
  border: 1px solid rgba(239, 68, 68, 0.2);
}
</style>
