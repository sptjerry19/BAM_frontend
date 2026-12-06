<script setup>
import { ref } from 'vue'
import { paymentAction, orderError, stateLabel } from '../../api/orders'
import { formatCurrency } from '../../utils/labels'

const props = defineProps({
  order: { type: Object, required: true },
  access: { type: String, default: '' },
  admin: { type: Boolean, default: false },
})
const emit = defineEmits(['updated'])
const busy = ref(false)
const error = ref('')
const notice = ref('')
const reason = ref('')
const receipt = ref('')
const amount = ref(null)
const returned = ref(false)

async function act(action, body = {}) {
  busy.value = true
  error.value = ''
  notice.value = ''
  try {
    const result = await paymentAction(
      props.order.public_id,
      action,
      body,
      props.access,
    )
    if (action === 'start') {
      sessionStorage.setItem('jb_payment_order', props.order.public_id)
      location.assign(result.url)
      return
    }
    if (action === 'bank' && result.status === 'pending') {
      notice.value = 'Số tiền chưa khớp tổng đơn. Đã ghi nhận để đối soát.'
    }
    reason.value = ''
    receipt.value = ''
    emit('updated')
  } catch (e) {
    error.value = orderError(e)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section
    v-if="order.payment"
    class="surface p-5 space-y-3"
    aria-label="Giao dịch thanh toán"
  >
    <h2 class="font-bold">Giao dịch thanh toán</h2>
    <p class="break-all">
      {{ order.payment.reference }} · {{ formatCurrency(order.payment.amount) }}
    </p>
    <p>{{ stateLabel(order.payment.status) }}</p>
    <p v-if="error" class="text-red-500" role="alert">{{ error }}</p>
    <p v-if="notice" role="status">{{ notice }}</p>
    <dl v-if="order.payment.bank" class="space-y-2">
      <div>
        <dt>Ngân hàng</dt>
        <dd>{{ order.payment.bank.name }}</dd>
      </div>
      <div>
        <dt>Số tài khoản</dt>
        <dd>{{ order.payment.bank.account }}</dd>
      </div>
      <div>
        <dt>Chủ tài khoản</dt>
        <dd>{{ order.payment.bank.beneficiary }}</dd>
      </div>
      <div>
        <dt>Nội dung chuyển khoản</dt>
        <dd class="font-bold break-all">{{ order.payment.reference }}</dd>
      </div>
    </dl>
    <button
      v-if="
        !admin &&
        order.payment.provider === 'momo' &&
        order.fulfillment_status === 'pending' &&
        order.payment.status === 'pending'
      "
      class="btn-primary rounded-xl px-4 py-3"
      :disabled="busy"
      @click="act('start')"
    >
      Mở MoMo Sandbox
    </button>
    <button
      v-if="!admin && order.payment.status === 'pending'"
      class="btn-text block"
      :disabled="busy"
      @click="emit('updated')"
    >
      Kiểm tra lại trạng thái
    </button>
    <p v-if="order.payment.refund" role="status">
      Hoàn tiền · {{ stateLabel(order.payment.refund.status) }} ·
      {{ formatCurrency(order.payment.refund.amount) }}
    </p>
    <form
      v-if="
        admin &&
        order.payment.provider === 'bank' &&
        order.payment.status === 'pending'
      "
      class="space-y-3"
      @submit.prevent="act('bank', { receipt, amount, reason })"
    >
      <h3 class="font-semibold">Xác nhận chuyển khoản từ sao kê</h3>
      <label class="block"
        >Số tiền thực nhận<input
          v-model.number="amount"
          type="number"
          min="1"
          required
          class="input-field block w-full p-2 rounded-lg"
      /></label>
      <label class="block"
        >Mã giao dịch trên sao kê<input
          v-model="receipt"
          required
          maxlength="160"
          class="input-field block w-full p-2 rounded-lg"
      /></label>
      <label class="block"
        >Lý do đối soát<input
          v-model="reason"
          required
          maxlength="1000"
          class="input-field block w-full p-2 rounded-lg"
      /></label>
      <button class="btn-primary px-4 py-3 rounded-xl" :disabled="busy">
        Ghi nhận chứng từ
      </button>
    </form>
    <form
      v-if="
        ['captured', 'review'].includes(order.payment.status) &&
        order.payment.amount > 0 &&
        !order.payment.refund
      "
      class="space-y-3"
      @submit.prevent="act('request', { reason })"
    >
      <label class="block"
        >Lý do yêu cầu hoàn toàn phần<input
          v-model="reason"
          required
          maxlength="1000"
          class="input-field block w-full p-2 rounded-lg"
      /></label>
      <button class="btn-primary px-4 py-3 rounded-xl" :disabled="busy">
        Yêu cầu hoàn tiền
      </button>
    </form>
    <form
      v-if="admin && order.payment.refund?.status === 'requested'"
      class="space-y-3"
      @submit.prevent="act('complete', { reason, receipt, returned })"
    >
      <h3 class="font-semibold">Ghi nhận hoàn tiền thủ công</h3>
      <p>
        Đối chiếu số tiền hoàn và chứng từ. Đơn đã giao cần nhập lại toàn bộ
        hàng và đối soát điểm trước khi hoàn.
      </p>
      <label class="block"
        >Mã chứng từ hoàn tiền<input
          v-model="receipt"
          required
          maxlength="160"
          class="input-field block w-full p-2 rounded-lg"
      /></label>
      <label class="block"
        >Lý do phê duyệt<input
          v-model="reason"
          required
          maxlength="1000"
          class="input-field block w-full p-2 rounded-lg"
      /></label>
      <label v-if="order.fulfillment_status === 'delivered'" class="flex gap-2"
        ><input v-model="returned" type="checkbox" required /> Đã nhận lại toàn
        bộ hàng vào kho</label
      >
      <button class="btn-primary px-4 py-3 rounded-xl" :disabled="busy">
        Xác nhận đã hoàn tiền
      </button>
    </form>
    <details v-if="admin && order.payment.events?.length">
      <summary>Nhật ký đối soát</summary>
      <ul class="space-y-2">
        <li
          v-for="event in order.payment.events"
          :key="event.id"
          class="break-words"
        >
          {{ event.created_at }} · {{ stateLabel(event.action)
          }}<span v-if="event.actor_id"> · #{{ event.actor_id }}</span>
          <p>{{ event.reason }}</p>
          <p v-if="event.evidence && event.action !== 'amount_mismatch'">
            {{ event.evidence }}
          </p>
        </li>
      </ul>
    </details>
  </section>
</template>
