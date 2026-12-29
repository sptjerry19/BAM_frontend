<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { contentStudio, contentStudioError } from '../../../api/contentStudio'
import ContentCalendar from './ContentCalendar.vue'
import ContentReviewModal from './ContentReviewModal.vue'
import PublishingPanel from './PublishingPanel.vue'
import { useRoute } from 'vue-router'
import { STATUS_LABELS, SLOT_LABELS, pillStyle, fmt } from './labels'

const overview = ref(null)
const items = ref([])
const itemsMeta = ref(null)
const runs = ref([])
const error = ref('')
const loading = ref(true)
const busy = ref(false)
const filters = ref({ status: '', slot: '' })
const page = ref(1)
let timer = null
const openId = ref(null)
const tiktokOutcome = String(useRoute().query.tiktok || '')
const calendarVersion = ref(0)
const activeTab = ref(tiktokOutcome ? 'publishing' : 'overview')
const tabs = [
  { id: 'overview', label: 'Tổng quan', glyph: '▦' },
  { id: 'calendar', label: 'Lịch nội dung', glyph: '▤' },
  { id: 'library', label: 'Kho nội dung', glyph: '▧' },
  { id: 'sources', label: 'Nguồn & bản quyền', glyph: '◇' },
  { id: 'publishing', label: 'Xuất bản', glyph: '↗' },
  { id: 'analytics', label: 'Hiệu suất', glyph: '▥' },
  { id: 'operations', label: 'Vận hành', glyph: '⚙' },
]
const counts = computed(() => overview.value?.items_by_status || {})
const amount = (...statuses) => statuses.reduce((sum, key) => sum + Number(counts.value[key] || 0), 0)
const allCount = computed(() => Object.values(counts.value).reduce((sum, n) => sum + Number(n || 0), 0))
const stages = computed(() => [
  { label: 'Ý tưởng & nguồn', detail: 'Nghiên cứu và xác minh', count: amount('idea','researching','source_verified'), tone: 'neutral', status: 'researching' },
  { label: 'Sản xuất', detail: 'Kịch bản, render, QC', count: amount('scripted','producing','quality_check'), tone: 'blue', status: 'producing' },
  { label: 'Chờ duyệt', detail: 'Kiểm tra nội dung', count: amount('needs_review'), tone: 'amber', status: 'needs_review' },
  { label: 'Sẵn sàng & lịch', detail: 'Chuẩn bị xuất bản', count: amount('ready','scheduling','scheduled'), tone: 'green', status: 'ready' },
  { label: 'Đã xuất bản', detail: 'Theo dõi kết quả', count: amount('published','measured'), tone: 'green', status: 'published' },
])
const cards = computed(() => [
  { label: 'Tổng nội dung', value: allCount.value, detail: 'Tất cả bài trong hệ thống', tone: 'neutral', tab: 'library', status: '' },
  { label: 'Tạo hôm nay', value: overview.value?.items_created_today ?? 0, detail: 'Theo giờ Việt Nam', tone: 'neutral', tab: 'calendar' },
  { label: 'Cần duyệt', value: amount('needs_review'), detail: 'Cần biên tập viên kiểm tra', tone: 'amber', tab: 'library', status: 'needs_review' },
  { label: 'Sẵn sàng đăng', value: amount('ready'), detail: 'Đã qua bước duyệt', tone: 'green', tab: 'library', status: 'ready' },
  { label: 'Đã xuất bản', value: amount('published','measured'), detail: 'Bài thực tế đã đăng', tone: 'blue', tab: 'publishing' },
  { label: 'Bị chặn / lỗi', value: amount('blocked','failed','publish_unknown','reconciliation'), detail: 'Cần xử lý trước khi đăng', tone: 'red', tab: 'operations' },
])
const sourceRows = ref([])
const sourceMeta = ref(null)
const sourcePage = ref(1)
const sourceBucket = ref('')
const sourceLoading = ref(false)
const sourceError = ref('')
let sourceRequest = 0
async function loadSources() {
  const request = ++sourceRequest
  sourceLoading.value = true
  sourceError.value = ''
  try {
    const res = await contentStudio.sources({ page: sourcePage.value, per_page: 20, ...(sourceBucket.value ? { bucket: sourceBucket.value } : {}) })
    if (request !== sourceRequest) return
    sourceRows.value = res.data || []
    sourceMeta.value = res.pagination
  } catch (e) {
    if (request === sourceRequest) sourceError.value = contentStudioError(e)
  } finally {
    if (request === sourceRequest) sourceLoading.value = false
  }
}
function chooseTab(id) {
  activeTab.value = id
  if (id === 'sources') loadSources()
}
function openCard(card) {
  if (card.tab === 'library') {
    filters.value.status = card.status || ''
    filters.value.slot = ''
    applyFilters()
  }
  chooseTab(card.tab)
}
function filterSource() { sourcePage.value = 1; loadSources() }
function stepSource(delta) { sourcePage.value += delta; loadSources() }

function onChanged() {
  calendarVersion.value++
  loadAll()
}

const flags = computed(() => overview.value?.flags ?? null)

async function loadOverview() {
  overview.value = (await contentStudio.overview()).data
}
async function loadItems() {
  const params = { page: page.value }
  if (filters.value.status) params.status = filters.value.status
  if (filters.value.slot) params.slot = filters.value.slot
  const res = await contentStudio.contents(params)
  items.value = res.data
  itemsMeta.value = res.pagination
}
async function loadRuns() {
  runs.value = (await contentStudio.runs({ per_page: 8 })).data
}
async function loadAll() {
  try {
    error.value = ''
    await Promise.all([loadOverview(), loadItems(), loadRuns()])
  } catch (e) {
    error.value = contentStudioError(e)
  } finally {
    loading.value = false
  }
}
function applyFilters() {
  page.value = 1
  loadAll()
}
function go(delta) {
  page.value += delta
  loadAll()
}

async function togglePause() {
  const pausing = !flags.value.paused
  const question = pausing
    ? 'Tạm dừng tự động hóa? Bước đang chạy sẽ hoàn tất, không có bước mới nào bắt đầu.'
    : 'Tiếp tục tự động hóa? Các tiến trình đang bị giữ sẽ được chạy tiếp.'
  if (!window.confirm(question)) return
  busy.value = true
  try {
    if (pausing) await contentStudio.pause('Tạm dừng từ trang quản trị')
    else await contentStudio.resume()
    await loadAll()
  } catch (e) {
    error.value = contentStudioError(e)
  } finally {
    busy.value = false
  }
}

onMounted(() => {
  loadAll()
  timer = setInterval(() => loadOverview().catch(() => {}), 30000)
})
onUnmounted(() => clearInterval(timer))
</script>

<template>
  <div class="admin-page studio-admin">
    <header class="studio-hero">
      <div class="studio-hero-copy">
        <p class="eyebrow">JBAM / Creator operations</p>
        <h1>Content Studio</h1>
        <p>Lên kế hoạch, sản xuất, duyệt và theo dõi nội dung cầu lông tại một nơi.</p>
      </div>
      <div class="studio-hero-actions">
        <span v-if="flags" class="studio-state" :class="flags.enabled && !flags.paused ? 'state-on' : 'state-off'"><span></span>{{ !flags.enabled ? 'Module chưa bật' : flags.paused ? 'Đã tạm dừng' : 'Đang hoạt động' }}</span>
        <button class="btn-ghost studio-control" type="button" :disabled="loading" @click="loadAll">↻ Làm mới</button>
      </div>
    </header>
    <p v-if="error" class="studio-alert" role="alert">{{ error }}</p>
    <div v-if="loading" class="studio-kpis"><div v-for="i in 6" :key="i" class="surface studio-stat shimmer" /></div>
    <template v-else-if="overview">
      <div v-if="!flags.enabled" class="studio-notice">
        <span class="studio-notice-icon">!</span><div><strong>Content Studio chưa được bật.</strong><p>Bạn vẫn có thể xem lịch, kho nội dung và trạng thái. Không có lịch tự động hoạt động khi module tắt.</p></div>
        <span class="studio-notice-tag">CHẾ ĐỘ XEM</span>
      </div>
      <nav class="studio-tabs" aria-label="Điều hướng Content Studio">
        <button v-for="tab in tabs" :key="tab.id" type="button" :aria-current="activeTab === tab.id ? 'page' : undefined" :class="{ 'is-active': activeTab === tab.id }" @click="chooseTab(tab.id)"><span aria-hidden="true">{{ tab.glyph }}</span>{{ tab.label }}</button>
      </nav>
      <template v-if="activeTab === 'overview'">
        <div class="studio-section-heading"><div><p class="eyebrow">Production overview</p><h2>Tình hình nội dung</h2></div><span v-if="overview.channel" class="studio-channel">{{ overview.channel.platform }} · {{ overview.channel.handle }}</span></div>
        <div class="studio-kpis">
          <button v-for="card in cards" :key="card.label" type="button" class="surface studio-stat studio-kpi" :data-tone="card.tone" @click="openCard(card)">
            <div class="studio-kpi-top"><span>{{ card.label }}</span><span aria-hidden="true">↗</span></div>
            <strong>{{ card.value.toLocaleString('vi-VN') }}</strong><small>{{ card.detail }}</small>
          </button>
        </div>
        <section class="surface studio-panel studio-flow-panel">
          <div class="studio-section-heading"><div><p class="eyebrow">Workflow</p><h2>Quy trình sản xuất</h2></div><span class="studio-subtle">{{ allCount }} nội dung</span></div>
          <div class="studio-flow">
            <div v-for="(stage, i) in stages" :key="stage.label" class="studio-stage" :data-tone="stage.tone">
              <span class="stage-index">0{{ i+1 }}</span><strong>{{ stage.count }}</strong><h3>{{ stage.label }}</h3><p>{{ stage.detail }}</p>
            </div>
          </div>
          <div class="studio-flow-foot"><span>Đang xử lý: <strong>{{ overview.pipeline.running_steps }}</strong> bước</span><span>Lỗi 24h: <strong>{{ overview.pipeline.failed_steps_24h }}</strong> bước</span><span>Cần đối soát đăng: <strong>{{ overview.publishing?.attention ?? 0 }}</strong> bài</span></div>
        </section>
        <div class="studio-two-panel">
          <section class="surface studio-panel">
            <div class="studio-section-heading"><div><p class="eyebrow">Review queue</p><h2>Cần bạn xử lý</h2></div><button class="btn-text" @click="chooseTab('operations')">Xem tất cả ↗</button></div>
            <div v-if="!overview.blockers.length" class="studio-empty"><div class="studio-empty-icon">✓</div><strong>Chưa có nội dung cần xử lý</strong><p>Bài chờ duyệt, lỗi hoặc bị chặn sẽ xuất hiện tại đây.</p></div>
            <div v-else class="studio-review-list"><button v-for="b in overview.blockers" :key="b.id" type="button" class="admin-row studio-review-row" @click="openId = b.id"><span><strong>{{ b.title || '(Chưa có tiêu đề)' }}</strong><small>{{ b.blocked_reason || SLOT_LABELS[b.slot] || b.slot }}</small></span><span class="pill" :style="pillStyle(b.status)">{{ STATUS_LABELS[b.status] || b.status }}</span></button></div>
          </section>
          <section class="surface studio-panel">
            <div class="studio-section-heading"><div><p class="eyebrow">Channel health</p><h2>Kênh xuất bản</h2></div><button class="btn-text" @click="chooseTab('publishing')">Chi tiết ↗</button></div>
            <div class="studio-channel-health"><div class="studio-platform-icon">♪</div><div><strong>TikTok</strong><p>{{ overview.publishing?.tiktok?.display_name || overview.channel?.handle || 'Chưa có tài khoản kết nối' }}</p></div><span class="pill" :style="pillStyle(overview.publishing?.tiktok?.ready ? 'ready' : 'blocked')">{{ overview.publishing?.tiktok?.ready ? 'Sẵn sàng' : 'Chưa sẵn sàng' }}</span></div>
            <div class="studio-health-grid"><div><span>Chờ gửi</span><strong>{{ overview.publishing?.queued ?? 0 }}</strong></div><div><span>Tự động đăng</span><strong>{{ flags.autopublish_enabled ? 'Bật' : 'Tắt' }}</strong></div></div>
            <p class="studio-muted">Chỉ xuất bản khi bài, quyền sử dụng và kết nối đáp ứng điều kiện.</p>
          </section>
        </div>
        <ContentCalendar :refresh-key="calendarVersion" @open="openId = $event" />
      </template>
      <ContentCalendar v-if="activeTab === 'calendar'" :refresh-key="calendarVersion" @open="openId = $event" />
      <section v-if="activeTab === 'sources'" class="surface studio-panel">
        <div class="studio-section-heading"><div><p class="eyebrow">Source library</p><h2>Nguồn & quyền sử dụng</h2></div><select v-model="sourceBucket" @change="filterSource"><option value="">Tất cả nguồn</option><option value="news">Tin tức</option><option value="reup">Video tham khảo</option><option value="spec">Thông số trang bị</option></select></div>
        <p class="studio-muted">Kiểm tra nguồn gốc và quyền sử dụng trước khi đưa tài sản vào quá trình sản xuất.</p>
        <p v-if="sourceError" class="studio-alert">{{ sourceError }}</p>
        <div v-else-if="sourceLoading" class="studio-empty">Đang tải nguồn…</div>
        <div v-else-if="!sourceRows.length" class="studio-empty"><div class="studio-empty-icon">◇</div><strong>Chưa có nguồn nào</strong><p>Nguồn tin, thông số và video đã ghi nhận sẽ xuất hiện ở đây.</p></div>
        <div v-else class="mt-4 overflow-x-auto"><table class="w-full text-left"><thead><tr><th>Nguồn</th><th>Nhóm</th><th>Quyền</th><th>Khả năng sử dụng</th></tr></thead><tbody><tr v-for="row in sourceRows" :key="row.id" class="admin-row"><td><strong>{{ row.title || row.creator || '#' + row.id }}</strong><div class="studio-muted">{{ row.platform }}</div></td><td>{{ row.bucket }}</td><td>{{ row.rights_status }}</td><td><span class="pill" :style="pillStyle(row.publishable ? 'ready' : 'blocked')">{{ row.publishable ? 'Được phép' : 'Chưa đủ quyền' }}</span><small v-for="problem in row.rights_problems || []" :key="problem" class="block studio-muted">{{ problem }}</small></td></tr></tbody></table></div>
        <div v-if="sourceMeta" class="flex items-center justify-between mt-4"><button class="btn-text" :disabled="sourcePage<=1" @click="stepSource(-1)">← Trước</button><span>{{ sourceMeta.current_page }} / {{ sourceMeta.last_page }}</span><button class="btn-text" :disabled="!sourceMeta.has_more_pages" @click="stepSource(1)">Sau →</button></div>
      </section>
      <PublishingPanel v-if="activeTab === 'publishing' || activeTab === 'analytics'" :view-mode="activeTab" :key="activeTab" :refresh-key="calendarVersion" :outcome="tiktokOutcome" @changed="onChanged" @open="openId = $event" />
      <template v-if="activeTab === 'operations'">
        <section class="surface studio-panel">
          <div class="studio-section-heading"><div><p class="eyebrow">System health</p><h2>Trạng thái vận hành</h2></div><button class="btn-ghost studio-control" :disabled="busy || !flags.enabled" @click="togglePause">{{ flags.paused ? 'Tiếp tục tự động hóa' : 'Tạm dừng tự động hóa' }}</button></div>
          <div class="studio-health-grid studio-health-grid-wide"><div><span>Bước đang chạy</span><strong>{{ overview.pipeline.running_steps }}</strong></div><div><span>Bước lỗi (24h)</span><strong>{{ overview.pipeline.failed_steps_24h }}</strong></div><div><span>Ổ đĩa còn trống</span><strong>{{ overview.system.disk_free_percent ?? '—' }}<template v-if="overview.system.disk_free_percent != null">%</template></strong></div><div><span>Phạm vi lịch</span><strong>{{ flags.schedule_scope }}</strong></div></div>
          <p class="studio-muted">Worker hoạt động gần nhất: {{ fmt(overview.system.last_step_heartbeat_at) }}</p>
        </section>
      <!-- Blockers -->
      <section class="surface studio-panel">
        <h2 class="font-heading font-bold text-[18px]">Cần xử lý</h2>
        <p v-if="!overview.blockers.length" class="mt-3 text-[13px]" style="color: var(--text-2)">
          Không có bài nào bị chặn hay lỗi.
        </p>
        <ul v-else class="mt-4 space-y-2">
          <li v-for="b in overview.blockers" :key="b.id" class="admin-row rounded-xl px-3 py-2.5 text-[13px]">
            <div class="flex flex-wrap items-center gap-2">
              <span class="mono" style="color: var(--text-3)">#{{ b.id }}</span>
              <button type="button" class="font-semibold underline text-left" @click="openId = b.id">
                {{ b.title || '(chưa có tiêu đề)' }}
              </button>
              <span class="pill" :style="pillStyle(b.status)">{{ STATUS_LABELS[b.status] || b.status }}</span>
              <span style="color: var(--text-3)">{{ SLOT_LABELS[b.slot] || b.slot }}</span>
            </div>
            <p class="mt-1" style="color: var(--text-2)">{{ b.blocked_reason }}</p>
          </li>
        </ul>
      </section>

      <!-- Pipeline runs -->
      <section class="surface studio-panel">
        <h2 class="font-heading font-bold text-[18px]">Pipeline gần đây</h2>
        <p v-if="!runs.length" class="mt-3 text-[13px]" style="color: var(--text-2)">
          Chưa có lần chạy nào. Kiểm tra worker bằng
          <span class="mono">php artisan content:smoke</span>.
        </p>
        <ul v-else class="mt-4 space-y-2">
          <li v-for="r in runs" :key="r.id" class="admin-row rounded-xl px-3 py-2.5 text-[13px]">
            <div class="flex flex-wrap items-center gap-2">
              <span class="pill" :style="pillStyle(r.status)">{{ r.status }}</span>
              <span class="font-semibold">{{ r.pipeline }}</span>
              <span v-if="r.content_item_id" class="mono" style="color: var(--text-3)">bài #{{ r.content_item_id }}</span>
              <span class="mono" style="color: var(--text-3)">{{ fmt(r.created_at) }}</span>
            </div>
            <p v-if="r.last_error" class="mt-1" style="color: #ef4444">{{ r.last_error }}</p>
          </li>
        </ul>
      </section>
          </template>
          <!-- Contents list -->
      <section v-if="overview && activeTab === 'library'" class="surface studio-panel">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="font-heading font-bold text-[18px]">Danh sách bài</h2>
          <div class="flex flex-wrap gap-2 text-[13px]">
            <select v-model="filters.slot" @change="applyFilters">
              <option value="">Mọi loại</option>
              <option v-for="(label, key) in SLOT_LABELS" :key="key" :value="key">{{ label }}</option>
            </select>
            <select v-model="filters.status" @change="applyFilters">
              <option value="">Mọi trạng thái</option>
              <option v-for="(label, key) in STATUS_LABELS" :key="key" :value="key">{{ label }}</option>
            </select>
          </div>
        </div>
        <p v-if="!items.length" class="mt-4 text-[13px]" style="color: var(--text-2)">Không có bài phù hợp.</p>
        <div v-else class="mt-4 overflow-x-auto">
          <table class="w-full text-[13px] text-left">
            <thead style="color: var(--text-3)">
              <tr>
                <th class="py-2 pr-3">#</th>
                <th class="py-2 pr-3">Tiêu đề</th>
                <th class="py-2 pr-3">Loại</th>
                <th class="py-2 pr-3">Trạng thái</th>
                <th class="py-2 pr-3">Lịch đăng</th>
                <th class="py-2">Cập nhật</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="it in items" :key="it.id" class="admin-row studio-click-row" @click="openId = it.id">
                <td class="py-2 pr-3 mono">{{ it.id }}</td>
                <td class="py-2 pr-3">
                  <button type="button" class="underline text-left" @click.stop="openId = it.id">{{ it.title || '(chưa có tiêu đề)' }}</button>
                </td>
                <td class="py-2 pr-3">{{ SLOT_LABELS[it.slot] || it.slot }} · {{ it.content_type }}</td>
                <td class="py-2 pr-3">
                  <span class="pill" :style="pillStyle(it.status)">{{ STATUS_LABELS[it.status] || it.status }}</span>
                  <div v-if="it.blocked_reason" class="text-[11px] mt-1" style="color: var(--text-3)">{{ it.blocked_reason }}</div>
                </td>
                <td class="py-2 pr-3 mono">{{ fmt(it.scheduled_at) }}</td>
                <td class="py-2 mono">{{ fmt(it.updated_at) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="itemsMeta" class="flex items-center justify-between mt-4 text-[13px]">
          <button class="btn-text" :disabled="page <= 1" @click="go(-1)">← Trước</button>
          <span class="mono" style="color: var(--text-3)">
            Trang {{ itemsMeta.current_page }} / {{ itemsMeta.last_page }} · {{ itemsMeta.total }} bài
          </span>
          <button class="btn-text" :disabled="!itemsMeta.has_more_pages" @click="go(1)">Sau →</button>
        </div>
      </section>

</template>
    <ContentReviewModal v-if="openId !== null" :key="openId" :item-id="openId" @close="openId = null" @changed="onChanged" />
  </div>
</template>
<style scoped>
.studio-admin{display:grid;gap:20px;min-width:0}.studio-hero{position:relative;overflow:hidden;border:1px solid var(--line);border-radius:22px;padding:35px 38px;display:flex;align-items:flex-end;justify-content:space-between;gap:24px;background:radial-gradient(ellipse at 95% 0%,#6581bd25,transparent 55%),var(--bg-2)}.studio-hero h1{font-size:clamp(32px,4vw,58px);font-weight:850;line-height:1.1;letter-spacing:-.045em;margin:12px 0}.studio-hero-copy>p:last-child{max-width:640px;color:var(--text-2);font-size:16px;line-height:1.6}.studio-hero-actions{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.studio-state{display:inline-flex;align-items:center;gap:8px;border:1px solid var(--line);border-radius:999px;padding:10px 14px;font-size:13px;font-weight:650;white-space:nowrap}.studio-state>span{width:8px;height:8px;border-radius:50%;background:#eab308}.state-on>span{background:#22c55e}.studio-control{min-height:44px;padding:10px 18px;border-radius:12px}.studio-notice{display:flex;align-items:center;gap:16px;background:#eab3080b;border:1px solid #eab30845;border-radius:16px;padding:18px 22px}.studio-notice-icon{display:grid;place-items:center;width:36px;height:36px;flex:none;border-radius:10px;background:#eab30822;color:#eab308;font-weight:800}.studio-notice strong{font-size:15px}.studio-notice p{font-size:13px;color:var(--text-2);margin-top:4px}.studio-notice-tag{margin-left:auto;color:#d4a321;font-size:10px;letter-spacing:.1em;white-space:nowrap}.studio-tabs{display:flex;gap:6px;padding:7px;border:1px solid var(--line);border-radius:15px;overflow-x:auto;background:var(--bg-2);scrollbar-width:thin}.studio-tabs button{display:flex;align-items:center;gap:9px;white-space:nowrap;font-size:14px;font-weight:650;padding:13px 16px;border-radius:10px;min-height:46px;color:var(--text-2);cursor:pointer;transition:background .18s,color .18s}.studio-tabs button span{font-size:18px;line-height:1}.studio-tabs button:hover{background:var(--bg-3);color:var(--text)}.studio-tabs button.is-active{background:var(--text);color:var(--bg)}.studio-section-heading{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap}.studio-section-heading h2{font-size:23px;font-weight:800;margin-top:5px;letter-spacing:-.025em}.studio-channel,.studio-subtle{font-size:13px;color:var(--text-3)}.studio-kpis{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:14px}.studio-stat{min-height:146px;border-radius:16px;padding:24px}.studio-kpi{text-align:left;cursor:pointer;display:flex;flex-direction:column;gap:9px;transition:transform .2s,border-color .2s;--tone:var(--text)}.studio-kpi:hover{transform:translateY(-3px);border-color:var(--text-3)}[data-tone=amber]{--tone:#d6a714}[data-tone=green]{--tone:#22a36d}[data-tone=blue]{--tone:#6488db}[data-tone=red]{--tone:#ef6464}.studio-kpi-top{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:13px;color:var(--text-2);font-weight:650}.studio-kpi-top span:last-child{color:var(--tone)}.studio-kpi>strong{font-size:38px;font-weight:800;line-height:1.15;color:var(--tone);font-variant-numeric:tabular-nums}.studio-kpi>small{font-size:12px;color:var(--text-3);line-height:1.4}.studio-panel{padding:28px;border-radius:18px;min-width:0}.studio-flow{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px;margin-top:22px}.studio-stage{position:relative;min-height:152px;border:1px solid var(--line);border-radius:13px;background:var(--bg-2);padding:18px;--tone:var(--text-2)}.studio-stage[data-tone=amber]{--tone:#d6a714}.studio-stage[data-tone=green]{--tone:#22a36d}.studio-stage[data-tone=blue]{--tone:#6488db}.stage-index{position:absolute;right:14px;top:14px;font-size:11px;color:var(--text-3);letter-spacing:.08em}.studio-stage>strong{display:block;font-size:31px;font-weight:800;color:var(--tone);margin:0 0 12px}.studio-stage h3{font-weight:740;font-size:15px}.studio-stage p{font-size:12px;color:var(--text-3);margin-top:5px}.studio-flow-foot{display:flex;flex-wrap:wrap;gap:12px 26px;margin-top:19px;padding-top:16px;border-top:1px solid var(--line);font-size:13px;color:var(--text-2)}.studio-flow-foot strong{color:var(--text)}.studio-two-panel{display:grid;grid-template-columns:1.35fr 1fr;gap:18px}.studio-empty{display:flex;align-items:center;justify-content:center;flex-direction:column;text-align:center;min-height:175px;gap:8px;color:var(--text-2);padding:18px}.studio-empty strong{font-size:15px;color:var(--text)}.studio-empty p{font-size:13px;max-width:410px;color:var(--text-3)}.studio-empty-icon{width:44px;height:44px;display:grid;place-items:center;border:1px solid var(--line);background:var(--bg-2);border-radius:14px;font-size:21px;margin-bottom:4px}.studio-review-list{display:grid;gap:7px;margin-top:15px}.studio-review-row{display:flex;text-align:left;align-items:center;justify-content:space-between;gap:12px;border-radius:12px;padding:12px;cursor:pointer}.studio-review-row small{display:block;font-size:12px;color:var(--text-3);margin-top:5px}.studio-channel-health{display:flex;align-items:center;gap:14px;margin:20px 0}.studio-platform-icon{display:grid;place-items:center;width:48px;height:48px;background:var(--text);color:var(--bg);border-radius:14px;font-size:28px}.studio-channel-health strong{font-size:17px}.studio-channel-health p{color:var(--text-3);font-size:12px;margin-top:4px}.studio-channel-health>.pill{margin-left:auto}.studio-health-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:16px 0}.studio-health-grid-wide{grid-template-columns:repeat(4,minmax(0,1fr))}.studio-health-grid>div{padding:17px;border:1px solid var(--line);border-radius:13px;background:var(--bg-2)}.studio-health-grid span{display:block;font-size:12px;color:var(--text-3);margin-bottom:7px}.studio-health-grid strong{font-size:23px;font-weight:800}.studio-muted{color:var(--text-3);font-size:13px;line-height:1.5}.studio-alert{border:1px solid #ef444455;background:#ef44440c;padding:14px;border-radius:12px;color:#ef6464}.studio-click-row{cursor:pointer}.studio-admin :deep(table td),.studio-admin :deep(table th){padding:15px 12px;font-size:14px}.studio-admin :deep(.admin-row){min-height:44px}.studio-admin :deep(button){cursor:pointer}.studio-admin :deep(button:disabled){cursor:not-allowed}.studio-admin :deep(select){min-height:40px;border:1px solid var(--line);border-radius:10px;padding:8px 12px;background:var(--bg-2);color:var(--text)}.studio-admin :deep(section.surface){min-width:0}
@media(max-width:1500px){.studio-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:1024px){.studio-flow{grid-template-columns:repeat(3,minmax(0,1fr))}.studio-two-panel{grid-template-columns:1fr}.studio-hero{align-items:flex-start;flex-direction:column}.studio-health-grid-wide{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:640px){.studio-admin{gap:14px}.studio-hero{padding:22px}.studio-notice{padding:14px;align-items:flex-start}.studio-notice-tag{display:none}.studio-tabs{margin-inline:0}.studio-tabs button{padding:10px 12px}.studio-kpis{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.studio-stat{min-height:126px;padding:15px}.studio-kpi>strong{font-size:30px}.studio-panel{padding:16px}.studio-flow{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.studio-stage{min-height:125px;padding:14px}.studio-section-heading h2{font-size:20px}.studio-channel-health{flex-wrap:wrap}.studio-channel-health>.pill{margin-left:0}}@media(prefers-reduced-motion:reduce){.studio-kpi{transition:none}.studio-kpi:hover{transform:none}}
</style>