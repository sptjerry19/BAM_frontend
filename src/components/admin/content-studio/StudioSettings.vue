<script setup>
import { onMounted, ref } from 'vue'
import { contentStudio, contentStudioError } from '../../../api/contentStudio'
import { SLOT_LABELS, fmt } from './labels'

const emit = defineEmits(['defaults'])
const data = ref(null)
const form = ref({})
const error = ref('')
const saved = ref('')
const busy = ref(false)

async function load() {
  try {
    data.value = (await contentStudio.settings()).data
    form.value = { ...data.value.defaults }
    emit('defaults', data.value.defaults)
  } catch (e) {
    error.value = contentStudioError(e)
  }
}

async function save() {
  busy.value = true
  error.value = ''
  saved.value = ''
  try {
    const { data } = await contentStudio.updateSettings({ defaults: form.value })
    emit('defaults', data)
    saved.value = 'Đã lưu mặc định cho bài mới.'
  } catch (e) {
    error.value = contentStudioError(e)
  } finally {
    busy.value = false
  }
}

onMounted(load)
</script>

<template>
  <details class="surface p-5 mb-5 text-[13px]">
    <summary class="font-heading font-bold text-[18px] cursor-pointer">Cấu hình và tình trạng vận hành</summary>
    <p v-if="error" role="alert" class="mt-3 text-red-500">{{ error }}</p>
    <template v-if="data">
      <form class="mt-4 flex flex-wrap gap-3 items-end" @submit.prevent="save">
        <label>Ngôn ngữ mặc định
          <select v-model="form.language" aria-label="Ngôn ngữ mặc định" class="input-field block rounded-lg p-2">
            <option value="vi">Tiếng Việt</option><option value="en">Tiếng Anh</option>
          </select>
        </label>
        <label>Chuyên mục mặc định
          <select v-model="form.slot" class="input-field block rounded-lg p-2">
            <option v-for="(label, slot) in SLOT_LABELS" :key="slot" :value="slot">{{ label }}</option>
          </select>
        </label>
        <button class="btn-primary px-4 py-2" :disabled="busy">Lưu cấu hình</button>
      </form>
      <p v-if="saved" role="status" class="mt-2">{{ saved }}</p>
      <dl class="grid gap-3 sm:grid-cols-2 mt-5">
        <div><dt class="font-semibold">Scheduler ghi nhận gần nhất</dt><dd>{{ data.health.scheduler_tick_at ? fmt(data.health.scheduler_tick_at) : 'Chưa ghi nhận' }}</dd></div>
        <div><dt class="font-semibold">Worker ghi nhận gần nhất</dt><dd>{{ data.health.worker_step_at ? fmt(data.health.worker_step_at) : 'Chưa ghi nhận' }}</dd></div>
        <div><dt class="font-semibold">Bước media gần nhất · {{ data.health.render_driver }}</dt><dd>{{ data.health.media_step_at ? fmt(data.health.media_step_at) : 'Chưa ghi nhận' }}</dd></div>
        <div><dt class="font-semibold">Kết nối TikTok</dt><dd>{{ data.health.tiktok_connected ? 'Có kết nối lưu trong hệ thống' : 'Chưa kết nối hoặc đã hết hạn' }}</dd></div>
      </dl>
      <p v-if="data.automation.env_locked" class="mt-3">Môi trường đang khóa tự động hóa. Tùy chọn tiếp tục chỉ có hiệu lực khi khóa được gỡ.</p>
      <button type="button" class="btn-text mt-3" @click="load">Làm mới tình trạng</button>
    </template>
  </details>
</template>
