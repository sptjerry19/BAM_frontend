<script setup>
import { ref, watch } from 'vue'
import { contentStudio, contentStudioError } from '../../../api/contentStudio'
import { PUBLICATION_LABELS, SLOT_LABELS, pillStyle, fmt, isWebUrl } from './labels'

const props = defineProps({
  viewMode: { type: String, default: 'publishing' },
  refreshKey: { type: Number, default: 0 },
  // outcome code TikTok's redirect brought back (?tiktok=...)
  outcome: { type: String, default: '' },
})
const emit = defineEmits(['changed', 'open'])

const OUTCOMES = {
  connected: 'Đã kết nối tài khoản TikTok.',
  denied: 'Bạn đã không cấp quyền cho ứng dụng.',
  expired: 'Liên kết cấp quyền đã hết hạn. Hãy bấm kết nối lại.',
  failed: 'Kết nối TikTok không thành công. Kiểm tra cấu hình rồi thử lại.',
}
const METRIC_FIELDS = [
  ['views', 'Lượt xem'],
  ['likes', 'Thích'],
  ['comments', 'Bình luận'],
  ['shares', 'Chia sẻ'],
  ['avg_watch_seconds', 'Xem TB (giây)'],
  ['completion_rate', 'Xem hết (%)'],
]

const health = ref(null)
const publications = ref([])
const score = ref(null)
const error = ref('')
const notice = ref('')
const busy = ref(false)
const editing = ref(null) // { id, kind: 'metrics' | 'resolve' }
const values = ref({})
const postUrl = ref('')

async function load() {
  try {
    const [h, list, analytics] = await Promise.all([
      contentStudio.tiktok(),
      contentStudio.publications({ per_page: 15 }),
      contentStudio.analytics({ range: 28 }),
    ])
    health.value = h.data
    publications.value = list.data
    score.value = analytics.data
  } catch (e) {
    error.value = contentStudioError(e)
  }
}

async function run(action) {
  busy.value = true
  error.value = ''
  notice.value = ''
  try {
    notice.value = (await action())?.message ?? ''
    editing.value = null
    emit('changed')
    await load()
  } catch (e) {
    error.value = contentStudioError(e)
  } finally {
    busy.value = false
  }
}

async function connect() {
  busy.value = true
  error.value = ''
  try {
    const url = (await contentStudio.tiktokConnect()).data.authorize_url
    window.location.assign(url)
  } catch (e) {
    error.value = contentStudioError(e)
    busy.value = false
  }
}
function disconnect() {
  if (!window.confirm('Ngắt kết nối TikTok? Bài đang chờ gửi sẽ không được gửi cho đến khi kết nối lại.')) return
  run(() => contentStudio.tiktokDisconnect())
}
function edit(publication, kind) {
  editing.value = { id: publication.id, kind }
  values.value = {}
  postUrl.value = ''
}
const saveMetrics = (id) => {
  const body = Object.fromEntries(Object.entries(values.value).filter(([, v]) => v !== '' && v !== null))
  run(() => contentStudio.saveMetrics(id, body))
}
const resolve = (id, posted) =>
  run(() => contentStudio.resolvePublication(id, posted ? { posted, url: postUrl.value } : { posted }))
const cancel = (id) => run(() => contentStudio.cancelPublication(id))

watch(() => props.refreshKey, load, { immediate: true })
</script>

<template>
  <section class="surface p-5 sm:p-6 mb-5 text-[13px]">
    <div class="publishing-heading"><p class="eyebrow">{{ props.viewMode === 'analytics' ? 'Performance' : 'Distribution' }}</p><h2>{{ props.viewMode === 'analytics' ? 'Hiệu suất nội dung' : 'Quản lý xuất bản' }}</h2><p>{{ props.viewMode === 'analytics' ? 'Theo dõi kết quả thật của nội dung đã đăng trong 28 ngày.' : 'Kiểm tra kết nối TikTok, lịch gửi và trạng thái các bài.' }}</p></div>
    <p v-if="OUTCOMES[outcome]" role="status" class="mt-2">{{ OUTCOMES[outcome] }}</p>
    <p v-if="notice" role="status" class="mt-2" style="color: #84cc16">{{ notice }}</p>
    <p v-if="error" role="alert" class="mt-2" style="color: #ef4444">{{ error }}</p>

    <template v-if="props.viewMode === 'publishing'">
    <!-- Connection -->
    <div v-if="health" class="mt-3">
      <div class="flex flex-wrap items-center gap-2">
        <span class="pill" :style="pillStyle(health.ready ? 'ready' : 'blocked')">
          {{ health.ready ? 'TikTok sẵn sàng' : 'TikTok chưa sẵn sàng' }}
        </span>
        <span v-if="health.connected">Tài khoản: <strong>{{ health.display_name || '(không rõ tên)' }}</strong></span>
        <span v-if="health.refresh_expires_soon" style="color: #facc15">Sắp hết hạn cấp quyền: {{ fmt(health.refresh_expires_at) }}</span>
        <button v-if="health.configured" type="button" class="btn-text" :disabled="busy" @click="connect">
          {{ health.connected ? 'Kết nối lại' : 'Kết nối TikTok' }}
        </button>
        <button v-if="health.connected" type="button" class="btn-text" :disabled="busy" @click="disconnect">Ngắt kết nối</button>
      </div>
      <ul v-if="health.problems.length" class="mt-2 list-disc pl-5" style="color: var(--text-2)">
        <li v-for="p in health.problems" :key="p">{{ p }}</li>
      </ul>
      <p v-if="health.connected && !health.metrics_available" class="mt-1" style="color: var(--text-3)">
        Tài khoản chưa cấp quyền video.list nên số liệu phải nhập tay.
      </p>
      <p v-if="health.last_error" class="mt-1" style="color: #ef4444">{{ health.last_error }}</p>
    </div>

    <!-- Publications -->
    <h3 class="mt-5 font-semibold">Bài đăng gần đây</h3>
    <p v-if="!publications.length" class="mt-2" style="color: var(--text-2)">
      Chưa có bài nào. Mở một bài “Sẵn sàng” để lên lịch hoặc ghi nhận đã đăng tay.
    </p>
    <ul v-else class="mt-2 space-y-2">
      <li v-for="p in publications" :key="p.id" class="admin-row rounded-xl px-3 py-2.5">
        <div class="flex flex-wrap items-center gap-2">
          <span class="pill" :style="pillStyle(p.status)">{{ PUBLICATION_LABELS[p.status] || p.status }}</span>
          <button type="button" class="underline text-left font-semibold" @click="emit('open', p.content_item_id)">
            {{ p.title || `Bài #${p.content_item_id}` }}
          </button>
          <span style="color: var(--text-3)">{{ p.provider === 'manual' ? 'đăng tay' : 'TikTok' }}</span>
          <span class="mono" style="color: var(--text-3)">{{ fmt(p.published_at || p.scheduled_at) }}</span>
          <a v-if="isWebUrl(p.public_url)" :href="p.public_url" target="_blank" rel="noopener noreferrer" class="underline">Xem bài</a>
          <button v-if="p.status === 'pending'" type="button" class="btn-text" :disabled="busy" @click="cancel(p.id)">Bỏ lịch</button>
          <button v-if="p.status === 'unknown'" type="button" class="btn-text" @click="edit(p, 'resolve')">Xác nhận kết quả</button>
          <button v-if="p.status === 'published'" type="button" class="btn-text" @click="edit(p, 'metrics')">Nhập số liệu</button>
        </div>
        <p v-if="p.metrics" class="mt-1" style="color: var(--text-2)">
          {{ p.metrics.views ?? '—' }} xem · {{ p.metrics.likes ?? '—' }} thích · {{ p.metrics.comments ?? '—' }} bình luận ·
          {{ p.metrics.shares ?? '—' }} chia sẻ
        </p>
        <p v-if="p.error_message" class="mt-1" style="color: #ef4444">{{ p.error_message }}</p>
        <p v-if="p.status === 'unknown'" class="mt-1" style="color: #facc15">
          Không rõ TikTok đã nhận bài hay chưa. Hãy mở tài khoản kiểm tra; hệ thống không tự gửi lại.
        </p>

        <div v-if="editing?.id === p.id && editing.kind === 'resolve'" class="mt-2 flex flex-wrap items-center gap-2">
          <input v-model="postUrl" class="input-field rounded-xl p-2 flex-1" placeholder="Link bài nếu đã đăng" />
          <button type="button" class="btn-ghost px-3 py-2" :disabled="busy || !postUrl.trim()" @click="resolve(p.id, true)">Đã đăng</button>
          <button type="button" class="btn-ghost px-3 py-2" :disabled="busy" @click="resolve(p.id, false)">Chưa đăng</button>
        </div>
        <form v-if="editing?.id === p.id && editing.kind === 'metrics'" class="mt-2 flex flex-wrap items-end gap-2" @submit.prevent="saveMetrics(p.id)">
          <label v-for="[key, name] in METRIC_FIELDS" :key="key" class="block">
            {{ name }}
            <input v-model="values[key]" type="number" min="0" step="any" class="input-field rounded-xl p-2 w-28 block" />
          </label>
          <button type="submit" class="btn-ghost px-3 py-2" :disabled="busy">Lưu</button>
        </form>
      </li>
    </ul>

    </template>
    <template v-if="props.viewMode === 'analytics'">
      <div v-if="score" class="metrics-kpis">
        <div><span>Bài đã đăng</span><strong>{{ score.totals.posts }}</strong></div>
        <div><span>Bài có số liệu</span><strong>{{ score.totals.measured }}</strong></div>
        <div><span>Lượt xem trung bình</span><strong>{{ score.totals.avg_views ?? '—' }}</strong></div>
        <div><span>Tỷ lệ tương tác</span><strong>{{ score.totals.engagement_rate == null ? '—' : score.totals.engagement_rate + '%' }}</strong></div>
      </div>
      <div v-if="score && !score.totals.posts" class="metrics-empty"><span>▥</span><strong>Chưa có dữ liệu hiệu suất</strong><p>Khi nội dung đã đăng và có số liệu, bảng phân tích theo nhóm sẽ tự xuất hiện.</p></div>
    <!-- Scorecard -->
    <template v-if="score && score.totals.posts">
      <h3 class="mt-5 font-semibold">28 ngày gần đây</h3>
      <div class="mt-2 overflow-x-auto">
        <table class="w-full text-left">
          <thead style="color: var(--text-3)">
            <tr>
              <th class="py-1 pr-3">Nhóm</th>
              <th class="py-1 pr-3">Bài</th>
              <th class="py-1 pr-3">Có số liệu</th>
              <th class="py-1 pr-3">Xem TB</th>
              <th class="py-1">Tương tác</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, slot) in { 'Tất cả': score.totals, ...score.by_slot }" :key="slot">
              <td class="py-1 pr-3">{{ SLOT_LABELS[slot] || slot }}</td>
              <td class="py-1 pr-3 mono">{{ row.posts }}</td>
              <td class="py-1 pr-3 mono">{{ row.measured }}<span v-if="!row.enough_data" title="Quá ít bài để kết luận"> *</span></td>
              <td class="py-1 pr-3 mono">{{ row.avg_views ?? '—' }}</td>
              <td class="py-1 mono">{{ row.engagement_rate === null ? '—' : `${row.engagement_rate}%` }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="mt-1" style="color: var(--text-3)">* Mẫu còn quá ít để kết luận.</p>
    </template>
    </template>
  </section>
</template>

<style scoped>
.publishing-heading h2{font-size:26px;font-weight:800;margin:5px 0}.publishing-heading>p:last-child{color:var(--text-3);font-size:14px;line-height:1.5}.metrics-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:22px 0}.metrics-kpis>div{border:1px solid var(--line);border-radius:14px;background:var(--bg-2);padding:20px}.metrics-kpis span{display:block;color:var(--text-3);font-size:13px;margin-bottom:9px}.metrics-kpis strong{font-size:31px;font-weight:800;line-height:1.2}.metrics-empty{display:grid;justify-items:center;align-content:center;gap:10px;text-align:center;min-height:240px;color:var(--text-3);border:1px dashed var(--line);border-radius:14px}.metrics-empty span{display:grid;place-items:center;width:52px;height:52px;background:var(--bg-2);border-radius:14px;font-size:25px}.metrics-empty strong{font-size:17px;color:var(--text)}.metrics-empty p{padding:0 12px;max-width:400px}@media(max-width:800px){.metrics-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.metrics-kpis>div{padding:14px}.metrics-kpis strong{font-size:24px}}
</style>