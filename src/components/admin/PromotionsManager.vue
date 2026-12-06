<script setup>
import { ref, onMounted } from 'vue'
import { listPromotions, savePromotion, orderError } from '../../api/orders'
const rows = ref([]),
  busy = ref(false),
  error = ref(''),
  notice = ref(''),
  editing = ref(null),
  page = ref(1),
  pages = ref(1)
function localDate(value) {
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16)
}
const fresh = () => ({
  code: '',
  type: 'fixed',
  value: 0,
  min_subtotal: 0,
  max_discount: null,
  max_uses: null,
  per_user_limit: null,
  allow_points: false,
  active: true,
  starts_at: localDate(Date.now()),
  ends_at: localDate(Date.now() + 86400000 * 7),
})
const form = ref(fresh())
async function load(next = 1) {
  busy.value = true
  error.value = ''
  try {
    const response = await listPromotions(true, { page: next })
    rows.value = response.rows
    page.value = next
    pages.value = response.pagination?.last_page || 1
  } catch (e) {
    error.value = orderError(e)
  } finally {
    busy.value = false
  }
}
function edit(row) {
  editing.value = row?.id || null
  form.value = row
    ? {
        ...row,
        starts_at: localDate(row.starts_at),
        ends_at: localDate(row.ends_at),
      }
    : fresh()
  notice.value = ''
}
async function save() {
  busy.value = true
  error.value = ''
  try {
    const data = {
      ...form.value,
      starts_at: new Date(form.value.starts_at).toISOString(),
      ends_at: new Date(form.value.ends_at).toISOString(),
    }
    for (const k of ['max_discount', 'max_uses', 'per_user_limit'])
      if (data[k] === '') data[k] = null
    await savePromotion(data, editing.value)
    notice.value = 'Đã lưu khuyến mãi.'
    edit(null)
    notice.value = 'Đã lưu khuyến mãi.'
    await load()
  } catch (e) {
    error.value = orderError(e)
  } finally {
    busy.value = false
  }
}
onMounted(() => load())
</script>
<template>
  <section class="space-y-5">
    <h1 class="text-3xl font-bold">Khuyến mãi</h1>
    <p>
      Voucher được kiểm tra trên server; lượt đang giữ cũng tính vào giới hạn.
      Đặt giới hạn mỗi tài khoản để chỉ dành cho thành viên.
    </p>
    <p v-if="error" role="alert" class="text-red-500">{{ error }}</p>
    <p v-if="notice" role="status">{{ notice }}</p>
    <p v-if="busy" role="status">Đang xử lý…</p>
    <div class="grid lg:grid-cols-2 gap-5 min-w-0">
      <div class="space-y-3">
        <button class="btn-primary p-3 rounded-xl" @click="edit(null)">
          Tạo khuyến mãi mới
        </button>
        <p v-if="!rows.length && !busy">Chưa có khuyến mãi.</p>
        <button
          v-for="row in rows"
          :key="row.id"
          class="surface p-4 w-full text-left block"
          @click="edit(row)"
        >
          <strong>{{ row.code }}</strong>
          <p>
            {{ row.type }} · {{ row.value }} ·
            {{ row.active ? 'Đang bật' : 'Đã tắt' }}
          </p></button
        ><button class="btn-text" @click="load(page)">Tải lại danh sách</button>
        <div class="flex justify-between gap-3">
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
      </div>
      <form class="surface p-5 space-y-4 min-w-0" @submit.prevent="save">
        <h2 class="font-bold text-xl">
          {{ editing ? 'Sửa voucher' : 'Voucher mới' }}
        </h2>
        <label class="block"
          >Mã<input
            v-model="form.code"
            required
            maxlength="40"
            class="input-field w-full p-2 rounded-lg mt-1" /></label
        ><label class="block"
          >Loại<select
            v-model="form.type"
            class="input-field w-full p-2 rounded-lg mt-1"
          >
            <option value="fixed">Giảm tiền cố định</option>
            <option value="percent">Giảm phần trăm</option>
            <option value="shipping">Giảm phí giao</option>
          </select></label
        ><label
          v-for="[key, label] in [
            ['value', 'Giá trị (VND hoặc %)'],
            ['min_subtotal', 'Đơn tối thiểu (VND)'],
            ['max_discount', 'Giảm tối đa (trống = không giới hạn)'],
            ['max_uses', 'Giới hạn tổng lượt (trống = không giới hạn)'],
            ['per_user_limit', 'Lượt mỗi tài khoản (trống = cả khách)'],
          ]"
          :key="key"
          class="block"
          >{{ label
          }}<input
            v-model.number="form[key]"
            type="number"
            :min="['max_uses', 'per_user_limit'].includes(key) ? 1 : 0"
            :required="['value', 'min_subtotal'].includes(key)"
            class="input-field w-full p-2 rounded-lg mt-1" /></label
        ><label class="block"
          >Bắt đầu<input
            v-model="form.starts_at"
            required
            type="datetime-local"
            class="input-field w-full p-2 rounded-lg mt-1" /></label
        ><label class="block"
          >Kết thúc<input
            v-model="form.ends_at"
            required
            type="datetime-local"
            class="input-field w-full p-2 rounded-lg mt-1" /></label
        ><label class="flex items-center gap-2"
          ><input v-model="form.allow_points" type="checkbox" /> Cho phép dùng
          cùng điểm</label
        ><label class="flex items-center gap-2"
          ><input v-model="form.active" type="checkbox" /> Bật voucher</label
        ><button class="btn-primary p-3 rounded-xl" :disabled="busy">
          Lưu voucher
        </button>
      </form>
    </div>
  </section>
</template>
