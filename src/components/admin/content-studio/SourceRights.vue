<script setup>
import { ref } from 'vue'
import { contentStudio, contentStudioError } from '../../../api/contentStudio'
import { isWebUrl } from './labels'

const sourceRows = ref([])
const page = ref(1)
const pagination = ref(null)
const error = ref('')
const notice = ref('')
const busy = ref(false)
const selected = ref(null)
const newSource = ref({ url: '', title: '', creator: '' })
const rights = ref({})
const proof = ref('')
const video = ref(null)
const labels = {
  rights_unverified: 'Chưa xác minh', owned: 'Sở hữu', licensed: 'Có giấy phép',
  permission_granted: 'Đã được cho phép', reference_only: 'Chỉ tham khảo',
  not_permitted: 'Không được phép', expired: 'Hết hạn',
}
async function load(next = page.value) {
  try {
    const result = await contentStudio.sources({ page: next, per_page: 10 })
    sourceRows.value = result.data
    pagination.value = result.pagination
    page.value = next
  } catch (e) {
    error.value = contentStudioError(e)
  }
}
function select(source) {
  selected.value = source
  const existing = source.license_evidence_json ?? {}
  rights.value = {
    rights_status: source.rights_status,
    granted_by: existing.granted_by ?? '',
    evidence: existing.evidence ?? '',
    expires_at: existing.expires_at ?? '',
    tiktok: (existing.platforms ?? []).includes('tiktok'),
    allow_edit: existing.allow_edit ?? false,
    allow_commercial: existing.allow_commercial ?? false,
    allow_original_audio: existing.allow_original_audio ?? false,
  }
  proof.value = ''
  video.value = null
}
async function perform(operation) {
  busy.value = true
  error.value = ''
  notice.value = ''
  try { await operation() } catch (e) { error.value = contentStudioError(e) }
  finally { busy.value = false }
}
function register() {
  perform(async () => {
    const { data } = await contentStudio.registerSource(newSource.value)
    select(data)
    newSource.value = { url: '', title: '', creator: '' }
    await load(1)
  })
}
function saveRights() {
  perform(async () => {
    const { rights_status, tiktok, ...evidence } = rights.value
    const result = await contentStudio.updateRights(selected.value.id, { rights_status, evidence: { ...evidence, platforms: tiktok ? ['tiktok'] : [] } })
    select(result.data)
    notice.value = result.data.blocked_item_ids?.length
      ? `Đã lưu quyền và chặn các bài #${result.data.blocked_item_ids.join(', #')}.`
      : 'Đã lưu quyền sử dụng nguồn.'
    await load()
  })
}
function upload(event) {
  const form = event.currentTarget
  perform(async () => {
    const payload = new FormData()
    payload.append('video', video.value)
    payload.append('basis', proof.value)
    const result = await contentStudio.uploadSource(selected.value.id, payload)
    form.reset()
    select(result.data)
    notice.value = 'Đã lưu tệp nguồn.'
    await load()
  })
}
</script>

<template>
  <details class="surface p-5 mb-5 text-[13px]" @toggle="$event.target.open && load()">
    <summary class="font-heading font-bold text-[18px] cursor-pointer">Nguồn và quyền sử dụng</summary>
    <form class="mt-4 grid gap-3 md:grid-cols-2" @submit.prevent="register">
      <label class="md:col-span-2">URL nguồn HTTPS
        <input v-model="newSource.url" type="url" required placeholder="https://" class="input-field block w-full rounded-lg p-2">
      </label>
      <label>Tiêu đề nguồn <input v-model="newSource.title" class="input-field block w-full rounded-lg p-2"></label>
      <label>Tác giả <input v-model="newSource.creator" class="input-field block w-full rounded-lg p-2"></label>
      <button class="btn-primary justify-self-start px-4 py-2" :disabled="busy">Ghi nhận nguồn</button>
    </form>
    <p v-if="error" role="alert" class="mt-3 text-red-500">{{ error }}</p>
    <p v-if="notice" role="status" class="mt-3">{{ notice }}</p>
    <div v-if="selected" class="admin-row mt-4 rounded-lg p-4 space-y-4">
      <h3 class="font-semibold">Quyền nguồn #{{ selected.id }}</h3>
      <p v-if="selected.rights_problems?.length">{{ selected.rights_problems.join(' · ') }}</p>
      <form class="grid gap-3 sm:grid-cols-2" @submit.prevent="saveRights">
        <label>Trạng thái
          <select v-model="rights.rights_status" aria-label="Trạng thái nguồn" class="input-field block w-full rounded-lg p-2">
            <option v-for="(label, key) in labels" :key="key" :value="key">{{ label }}</option>
          </select>
        </label>
        <label>Được cấp bởi <input v-model="rights.granted_by" class="input-field block w-full rounded-lg p-2"></label>
        <label>Hết hạn <input v-model="rights.expires_at" type="date" class="input-field block w-full rounded-lg p-2"></label>
        <label>Bằng chứng <textarea v-model="rights.evidence" rows="2" class="input-field block w-full rounded-lg p-2" /></label>
        <div class="sm:col-span-2 flex flex-wrap gap-3">
          <label><input v-model="rights.tiktok" type="checkbox"> TikTok</label>
          <label><input v-model="rights.allow_edit" type="checkbox"> Được chỉnh sửa</label>
          <label><input v-model="rights.allow_commercial" type="checkbox"> Dùng thương mại</label>
          <label><input v-model="rights.allow_original_audio" type="checkbox"> Dùng âm thanh gốc</label>
        </div>
        <button class="btn-primary justify-self-start px-4 py-2" :disabled="busy">Lưu quyền</button>
      </form>
      <form v-if="selected.bucket === 'reup' && selected.download_status !== 'downloaded'" class="grid gap-3 border-t border-current/15 pt-3" @submit.prevent="upload">
        <label>Tệp video được cấp <input type="file" required accept="video/mp4,video/quicktime,video/webm,.mkv" class="block w-full" @change="video = $event.target.files[0]"></label>
        <label>Tệp được cung cấp qua đâu?
          <input v-model="proof" required maxlength="100" class="input-field block w-full rounded-lg p-2">
        </label>
        <button class="btn-primary justify-self-start px-4 py-2" :disabled="busy || !video">Tải tệp nguồn</button>
      </form>
    </div>
    <ul class="mt-4 divide-y divide-current/15">
      <li v-for="source in sourceRows" :key="source.id" class="py-2 flex flex-wrap items-center gap-3">
        <button class="btn-text" type="button" @click="select(source)">#{{ source.id }} · {{ source.title || source.creator || source.platform }}</button>
        <span>{{ labels[source.rights_status] }} · {{ source.publishable ? 'Có quyền đăng' : 'Chưa đủ quyền đăng' }}</span>
        <a v-if="isWebUrl(source.canonical_url)" :href="source.canonical_url" target="_blank" rel="noopener noreferrer" class="underline">Mở nguồn</a>
      </li>
    </ul>
    <p v-if="!sourceRows.length" class="mt-3">Chưa có nguồn.</p>
    <div v-if="pagination" class="mt-3 flex gap-4">
      <button class="btn-text" :disabled="page <= 1" @click="load(page - 1)">Trước</button>
      <span>Trang {{ page }} / {{ pagination.last_page }}</span>
      <button class="btn-text" :disabled="!pagination.has_more_pages" @click="load(page + 1)">Sau</button>
    </div>
  </details>
</template>
