<script setup>
import { onMounted, ref } from 'vue'
import api from '../../api/client'
import { getMembers } from '../../api'
import { todayISO } from '../../utils/booking'

const rows = ref([])
const page = ref(1)
const last = ref(1)
const form = ref(null)
const busy = ref(false)
const loading = ref(false)
const error = ref('')
const members = ref([])
const status = { draft: 'Chờ duyệt', approved: 'Đã duyệt', cancelled: 'Đã hủy' }

async function load(target = page.value) {
  loading.value = true
  error.value = ''
  try {
    const response = await api.get('/admin/matches', { params: { page: target } })
    rows.value = response.data
    page.value = target
    last.value = response.api?.meta?.pagination?.last_page ?? 1
  } catch (e) {
    error.value = e.api?.message || 'Không tải được kết quả.'
  } finally {
    loading.value = false
  }
}

async function search(query) {
  try {
    const result = await getMembers(query, undefined, { per_page: 50 })
    members.value = result
  } catch {
    error.value = 'Không tải được danh sách thành viên.'
  }
}

function edit(row) {
  form.value = row
    ? { id: row.id, revision: row.revision, first_id: Number(row.first_id), second_id: Number(row.second_id),
        winner_id: Number(row.winner_id), played_on: row.played_on, note: row.note ?? '' }
    : { first_id: '', second_id: '', winner_id: '', played_on: todayISO(), note: '' }
}

async function perform(operation) {
  busy.value = true
  error.value = ''
  try {
    await operation()
    form.value = null
    await load()
  } catch (e) {
    error.value = Object.values(e.api?.errors ?? {}).flat()[0] || e.api?.message || 'Không lưu được kết quả. Hãy thử lại.'
  } finally {
    busy.value = false
  }
}

function save() {
  const { id, ...payload } = form.value
  perform(() => id ? api.patch('/admin/matches/' + id, { ...payload, action: 'edit' }) : api.post('/admin/matches', payload))
}

function decide(row, action) {
  const question = action === 'approve' ? 'Duyệt và ghi điểm trận này?' : 'Hủy kết quả và rút điểm của trận này?'
  if (window.confirm(question)) {
    perform(() => api.patch('/admin/matches/' + row.id, { revision: row.revision, action }))
  }
}

onMounted(() => { load(); search('') })
</script>

<template>
  <div class="admin-page">
    <header class="admin-page__head">
      <h1 class="page-title">Kết quả trận</h1>
      <p class="lede mt-2">Trận đơn đã duyệt tính 3 điểm thắng và 1 điểm thua. Sửa kết quả sẽ thu hồi điểm cũ và yêu cầu duyệt lại.</p>
    </header>
    <p v-if="error" role="alert" class="my-3 text-red-500">{{ error }}</p>
    <div class="flex gap-4 my-4">
      <button type="button" class="btn-primary px-4 py-2" :disabled="busy" @click="edit()">Ghi kết quả</button>
      <button type="button" class="btn-text" :disabled="busy || loading" @click="load()">Tải lại</button>
    </div>
    <form v-if="form" class="surface p-4 grid gap-3 sm:grid-cols-2 mb-5" @submit.prevent="save">
      <label class="sm:col-span-2">Tìm mã thành viên theo tên <input type="search" class="input-field block rounded-lg p-2" @change="search($event.target.value)"></label>
      <datalist id="match-members"><option v-for="member in members" :key="member.id" :value="member.id">{{ member.name }}</option></datalist>
      <label>Mã tay vợt thứ nhất <input v-model.number="form.first_id" list="match-members" type="number" min="1" required class="input-field block w-full rounded-lg p-2"></label>
      <label>Mã tay vợt thứ hai <input v-model.number="form.second_id" list="match-members" type="number" min="1" required class="input-field block w-full rounded-lg p-2"></label>
      <label>Người thắng <select v-model.number="form.winner_id" required class="input-field block w-full rounded-lg p-2">
        <option value="" disabled>Chọn một tay vợt</option>
        <option v-if="form.first_id" :value="form.first_id">Tay vợt thứ nhất · #{{ form.first_id }}</option>
        <option v-if="form.second_id && form.second_id !== form.first_id" :value="form.second_id">Tay vợt thứ hai · #{{ form.second_id }}</option>
      </select></label>
      <label>Ngày thi đấu <input v-model="form.played_on" type="date" :max="todayISO()" required class="input-field block w-full rounded-lg p-2"></label>
      <label class="sm:col-span-2">Ghi chú <textarea v-model="form.note" rows="2" maxlength="500" class="input-field block w-full rounded-lg p-2" /></label>
      <div class="flex gap-3">
        <button class="btn-primary px-4 py-2" :disabled="busy">Lưu kết quả</button>
        <button type="button" class="btn-text" @click="form = null">Đóng</button>
      </div>
    </form>
    <p v-if="loading" role="status">Đang tải kết quả…</p>
    <p v-else-if="!rows.length && !error">Chưa có kết quả trận.</p>
    <ul v-else class="space-y-3">
      <li v-for="row in rows" :key="row.id" class="surface p-4 flex flex-wrap gap-4 justify-between">
        <div>
          <p class="font-semibold">{{ row.first_name }} – {{ row.second_name }}</p>
          <p>{{ row.played_on }} · {{ status[row.status] }} · Thắng {{ row.winner_id === row.first_id ? row.first_name : row.second_name }}</p>
          <p v-if="row.note">{{ row.note }}</p>
        </div>
        <div v-if="row.status !== 'cancelled'" class="flex gap-3">
          <button v-if="row.status === 'draft'" class="btn-text" :disabled="busy" @click="decide(row, 'approve')">Duyệt</button>
          <button class="btn-text" :disabled="busy" @click="edit(row)">Sửa</button>
          <button class="btn-text" :disabled="busy" @click="decide(row, 'cancel')">Hủy</button>
        </div>
      </li>
    </ul>
    <div v-if="last > 1" class="mt-4 flex gap-4">
      <button class="btn-text" :disabled="page <= 1 || loading" @click="load(page - 1)">Trước</button>
      <span>{{ page }}/{{ last }}</span>
      <button class="btn-text" :disabled="page >= last || loading" @click="load(page + 1)">Sau</button>
    </div>
  </div>
</template>
