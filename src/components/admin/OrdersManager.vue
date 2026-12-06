<script setup>
import { ref, onMounted, computed } from 'vue'
import { useRoute } from 'vue-router'
import PaymentPanel from '../common/PaymentPanel.vue'
import {
  listOrders,
  getOrder,
  transitionOrder,
  stateLabel,
  orderError,
} from '../../api/orders'
import { formatCurrency } from '../../utils/labels'
const rows = ref([]),
  selected = ref(null),
  error = ref(''),
  busy = ref(false),
  page = ref(1),
  pages = ref(1)
const filters = ref({
  fulfillment_status: '',
  payment_status: '',
  search: '',
  from: '',
  to: '',
})
const action = ref('confirmed'),
  reason = ref(''),
  tracking = ref(''),
  collected = ref(false)
const states = [
  'pending',
  'confirmed',
  'packing',
  'shipped',
  'delivered',
  'cancelled',
  'expired',
  'legacy',
]
const next = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['packing', 'cancelled'],
  packing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
}
const route = useRoute()
const availableActions = computed(() => {
  const order = selected.value
  if (!order || order.payment_status === 'refunded') return []
  const actions = next[order.fulfillment_status] || []
  if (order.payment_status === 'paid') return actions.filter(action => action !== 'cancelled')
  if (order.payment_method !== 'cod') return actions.filter(action => action === 'cancelled')
  return actions
})
async function load(n = 1) {
  busy.value = true
  error.value = ''
  try {
    const r = await listOrders(
      Object.fromEntries(
        Object.entries({ ...filters.value, page: n }).filter(
          ([, v]) => v !== '',
        ),
      ),
      true,
    )
    rows.value = r.rows
    pages.value = r.pagination?.last_page || 1
    page.value = n
  } catch (e) {
    error.value = orderError(e)
  } finally {
    busy.value = false
  }
}
async function open(order) {
  busy.value = true
  error.value = ''
  try {
    selected.value = await getOrder(order.public_id || order.id)
    action.value = availableActions.value[0] || ''
    reason.value = ''
    tracking.value = selected.value.tracking_number || ''
    collected.value = false
  } catch (e) {
    error.value = orderError(e)
  } finally {
    busy.value = false
  }
}
async function save() {
  busy.value = true
  error.value = ''
  try {
    selected.value = await transitionOrder(selected.value.public_id, {
      status: action.value,
      reason: reason.value,
      tracking_number: tracking.value || null,
      cod_collected: collected.value,
    })
    action.value = availableActions.value[0] || ''
    reason.value = ''
    await load(page.value)
  } catch (e) {
    error.value = orderError(e)
  } finally {
    busy.value = false
  }
}
onMounted(async () => {
  await load()
  if (typeof route.query.order === 'string') await open({ public_id: route.query.order })
})
</script>
<template>
  <section class="space-y-5">
    <h1 class="text-3xl font-bold">Quản lý đơn hàng</h1>
    <form
      class="surface p-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-3"
      @submit.prevent="load()"
    >
      <label
        >Trạng thái giao<select
          v-model="filters.fulfillment_status"
          class="input-field w-full p-2 rounded-lg mt-1"
        >
          <option value="">Tất cả</option>
          <option v-for="s in states" :key="s" :value="s">
            {{ stateLabel(s) }}
          </option>
        </select></label
      ><label
        >Trạng thái tiền<select
          v-model="filters.payment_status"
          class="input-field w-full p-2 rounded-lg mt-1"
        >
          <option value="">Tất cả</option>
          <option
            v-for="s in ['cod_due', 'paid', 'void', 'unverified']"
            :key="s"
            :value="s"
          >
            {{ stateLabel(s) }}
          </option>
        </select></label
      ><label
        >Khách hàng<input
          v-model="filters.search"
          class="input-field w-full p-2 rounded-lg mt-1"
          placeholder="Tên hoặc email" /></label
      ><label
        >Từ ngày<input
          v-model="filters.from"
          type="date"
          class="input-field w-full p-2 rounded-lg mt-1" /></label
      ><label
        >Đến ngày<input
          v-model="filters.to"
          type="date"
          class="input-field w-full p-2 rounded-lg mt-1" /></label
      ><button class="btn-primary p-3 rounded-xl self-end" :disabled="busy">
        Lọc đơn
      </button>
    </form>
    <p v-if="error" role="alert" class="text-red-500">{{ error }}</p>
    <p v-if="busy" role="status">Đang xử lý…</p>
    <p v-if="!busy && !rows.length" class="surface p-5">
      Không có đơn phù hợp.
    </p>
    <div class="grid xl:grid-cols-2 gap-5 min-w-0">
      <div class="space-y-3 min-w-0">
        <button
          v-for="order in rows"
          :key="order.id"
          class="surface p-4 text-left w-full block"
          @click="open(order)"
        >
          <strong class="break-all">{{
            order.public_id || `Đơn cũ #${order.id}`
          }}</strong>
          <p class="mt-2">
            {{ order.customer_name }} · {{ formatCurrency(order.total) }}
          </p>
          <p class="text-sm">
            {{ stateLabel(order.fulfillment_status) }} /
            {{ stateLabel(order.payment_status) }}
          </p>
          <p v-if="order.cancellation_requested_at" class="text-amber-600">
            Có yêu cầu hủy
          </p>
        </button>
        <div class="flex justify-between gap-3">
          <button
            class="btn-text"
            :disabled="page <= 1 || busy"
            @click="load(page - 1)"
          >
            Trước</button
          ><span>{{ page }}/{{ pages }}</span
          ><button
            class="btn-text"
            :disabled="page >= pages || busy"
            @click="load(page + 1)"
          >
            Sau
          </button>
        </div>
      </div>
      <article v-if="selected" class="surface p-5 space-y-4 min-w-0 self-start">
        <h2 class="text-xl font-bold break-all">
          {{ selected.public_id || `Đơn #${selected.id}` }}
        </h2>
        <p>{{ selected.customer_name }} · {{ selected.customer_phone }}</p>
        <p class="break-all">{{ selected.customer_email }}</p>
        <p>{{ selected.shipping_address }}</p>
        <ul class="space-y-2">
          <li v-for="item in selected.items" :key="item.product_id">
            {{ item.name || `#${item.product_id}` }} × {{ item.qty }} —
            {{ formatCurrency(item.line_total ?? item.price * item.qty) }}
          </li>
        </ul>
        <p>
          Phí giao: {{ formatCurrency(selected.shipping_fee) }} · Giảm:
          {{
            formatCurrency(selected.voucher_discount + selected.points_discount)
          }}
        </p>
        <p class="font-bold">Tổng: {{ formatCurrency(selected.total) }}</p>
        <PaymentPanel :key="selected.id" :order="selected" admin @updated="open(selected)" />
        <p>
          {{ stateLabel(selected.fulfillment_status) }} /
          {{ stateLabel(selected.payment_status) }}
        </p>
        <form
          v-if="availableActions.length"
          class="space-y-3 border-t pt-4"
          @submit.prevent="save"
        >
          <label class="block"
            >Chuyển trạng thái<select
              v-model="action"
              class="input-field w-full p-2 rounded-lg mt-1"
            >
              <option
                v-for="s in availableActions"
                :key="s"
                :value="s"
              >
                {{ stateLabel(s) }}
              </option>
            </select></label
          ><label class="block"
            >Lý do / bằng chứng xử lý<textarea
              v-model="reason"
              required
              maxlength="1000"
              class="input-field w-full p-2 rounded-lg mt-1"
            ></textarea></label
          ><label v-if="action === 'shipped'" class="block"
            >Mã vận đơn<input
              v-model="tracking"
              required
              class="input-field w-full p-2 rounded-lg mt-1" /></label
          ><label v-if="action === 'delivered' && selected.payment_method === 'cod'" class="flex items-start gap-2"
            ><input v-model="collected" type="checkbox" required /> Đã xác minh
            giao thành công và thu đủ
            {{ formatCurrency(selected.total) }} COD</label
          ><button
            class="btn-primary p-3 rounded-xl"
            :disabled="busy || !reason.trim()"
          >
            Lưu trạng thái
          </button>
        </form>
        <p v-else class="text-sm">
          Đơn đã kết thúc hoặc thuộc dữ liệu cũ cần đối soát.
        </p>
        <h3 class="font-bold">Nhật ký xử lý</h3>
        <details v-if="selected.notifications?.length" class="text-sm">
          <summary>Thông báo qua email</summary>
          <ul class="mt-2 space-y-2">
            <li v-for="message in selected.notifications" :key="message.id">
              Sự kiện #{{ message.event_id }}:
              {{
                message.status === 'sent'
                  ? 'Đã gửi'
                  : 'Chờ gửi / thử lại tự động'
              }}
              · {{ message.attempts }} lượt xử lý
            </li>
          </ul>
        </details>
        <ol class="space-y-3">
          <li v-for="event in selected.events" :key="event.id" class="text-sm">
            {{ new Date(event.created_at).toLocaleString('vi-VN') }} ·
            {{ event.action }} ·
            {{
              event.actor_id ? `User #${event.actor_id}` : 'Hệ thống / khách'
            }}
            <p>{{ event.reason }}</p>
          </li>
        </ol>
      </article>
    </div>
  </section>
</template>
