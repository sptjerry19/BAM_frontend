<script setup>
import { ref, computed, onMounted } from 'vue'
import { contentStudio, contentStudioError } from '../../../api/contentStudio'
import { PUBLICATION_LABELS, PRIVACY_LABELS, pillStyle, fmt } from './labels'

// The screen TikTok's Content Sharing Guidelines describe: the creator sees who posts,
// picks privacy without a default, switches interactions on by hand, discloses
// promotion and agrees before anything is queued.
const props = defineProps({ itemId: { type: Number, required: true } })
const emit = defineEmits(['changed'])

const MUSIC_URL = 'https://www.tiktok.com/legal/page/global/music-usage-confirmation/en'
const BRANDED_URL = 'https://www.tiktok.com/legal/page/global/bc-policy/en'

const data = ref(null)
const error = ref('')
const notice = ref('')
const busy = ref(false)
const mode = ref('tiktok')
const form = ref(null)
const manual = ref({ url: '', published_at: '' })

const emptyForm = (defaults) => ({
  title: defaults.title,
  caption: defaults.caption,
  privacy_level: '',
  allow_comment: false,
  allow_duet: false,
  allow_stitch: false,
  commercial: false,
  your_brand: false,
  branded_content: false,
  ai_generated: defaults.ai_generated,
  auto_add_music: false,
  scheduled_at: '',
  consent: false,
})

async function load() {
  try {
    data.value = (await contentStudio.publishPreview(props.itemId)).data
    form.value = emptyForm(data.value.defaults)
  } catch (e) {
    error.value = contentStudioError(e)
  }
}

const isVideo = computed(() => data.value?.media_type === 'video')
const creator = computed(() => data.value?.creator)
const commercialIncomplete = computed(() => form.value?.commercial && !form.value.your_brand && !form.value.branded_content)
const label = computed(() => {
  if (!form.value?.commercial) return ''
  if (form.value.branded_content) return "Your photo/video will be labeled as 'Paid partnership'"
  return form.value.your_brand ? "Your photo/video will be labeled as 'Promotional content'" : ''
})
const canSend = computed(
  () => !busy.value && !!creator.value && form.value.privacy_level !== '' && form.value.consent && !commercialIncomplete.value,
)
// the channel plans in Vietnam time
const toIso = (local) => (local ? `${local}:00+07:00` : null)

function toggleBranded() {
  // branded content can never be private
  if (form.value.branded_content && form.value.privacy_level === 'SELF_ONLY') form.value.privacy_level = ''
}

async function run(action) {
  busy.value = true
  error.value = ''
  notice.value = ''
  try {
    notice.value = (await action()).message
    emit('changed')
    await load()
  } catch (e) {
    error.value = contentStudioError(e)
    if (e?.response?.status === 409) {
      emit('changed')
      await load()
    }
  } finally {
    busy.value = false
  }
}

function send() {
  run(() =>
    contentStudio.publish(props.itemId, {
      ...form.value,
      scheduled_at: toIso(form.value.scheduled_at),
      lock_version: data.value.lock_version,
      render_version: data.value.render_version,
      accepted: data.value.findings.map((f) => f.code),
    }),
  )
}
const record = () =>
  run(() =>
    contentStudio.publishManual(props.itemId, {
      lock_version: data.value.lock_version,
      url: manual.value.url,
      published_at: toIso(manual.value.published_at),
    }),
  )
const cancel = () => run(() => contentStudio.cancelPublication(data.value.publication.id))

onMounted(load)
</script>

<template>
  <section class="mt-5 pt-4" style="border-top: 1px solid var(--line)">
    <h3 class="font-semibold">Đăng bài</h3>
    <p v-if="notice" role="status" class="mt-2" style="color: #84cc16">{{ notice }}</p>
    <p v-if="error" role="alert" class="mt-2" style="color: #ef4444">{{ error }}</p>
    <p v-if="!data" class="mt-2" style="color: var(--text-3)">Đang tải…</p>

    <template v-else-if="data.publication">
      <p class="mt-2">
        <span class="pill" :style="pillStyle(data.publication.status)">
          {{ PUBLICATION_LABELS[data.publication.status] || data.publication.status }}
        </span>
        <span class="ml-2" style="color: var(--text-2)">Giờ: {{ fmt(data.publication.scheduled_at) }}</span>
      </p>
      <button v-if="data.publication.status === 'pending'" type="button" class="btn-text mt-2" :disabled="busy" @click="cancel">
        Bỏ lịch đăng này
      </button>
    </template>

    <template v-else>
      <div class="mt-2 flex gap-4">
        <label><input v-model="mode" type="radio" value="tiktok" /> Đăng qua TikTok</label>
        <label><input v-model="mode" type="radio" value="manual" /> Tôi đã đăng tay</label>
      </div>

      <div v-if="mode === 'manual'" class="mt-3 space-y-2">
        <input v-model="manual.url" class="input-field w-full rounded-xl p-2" placeholder="Link bài trên tiktok.com" />
        <label class="block">
          Giờ đã đăng (giờ Việt Nam, để trống nếu vừa đăng)
          <input v-model="manual.published_at" type="datetime-local" class="input-field rounded-xl p-2 ml-2" />
        </label>
        <button type="button" class="btn-primary px-5 py-2" :disabled="busy || !manual.url.trim()" @click="record">Ghi nhận đã đăng</button>
      </div>

      <div v-else-if="!data.health.ready" class="mt-3">
        <p>Chưa đăng qua TikTok được:</p>
        <ul class="list-disc pl-5" style="color: var(--text-2)">
          <li v-for="p in data.health.problems" :key="p">{{ p }}</li>
        </ul>
        <p class="mt-1" style="color: var(--text-3)">Gói xuất vẫn dùng được: đăng tay rồi chọn “Tôi đã đăng tay”.</p>
      </div>

      <p v-else-if="!creator" class="mt-3" style="color: #ef4444">
        Chưa lấy được thông tin tài khoản từ TikTok. {{ data.creator_error }}
      </p>

      <div v-else class="mt-3 space-y-3">
        <p>Đăng vào tài khoản: <strong>{{ creator.creator_nickname }}</strong></p>
        <label v-if="!isVideo" class="block">
          Tiêu đề
          <input v-model="form.title" maxlength="90" class="input-field w-full rounded-xl p-2 mt-1" />
        </label>
        <label class="block">
          {{ isVideo ? 'Caption' : 'Mô tả' }}
          <textarea v-model="form.caption" rows="4" class="input-field w-full rounded-xl p-2 mt-1" />
        </label>

        <label class="block">
          Ai xem được bài này
          <select v-model="form.privacy_level" class="input-field rounded-xl p-2 ml-2">
            <option value="" disabled>Chọn quyền riêng tư</option>
            <option
              v-for="level in creator.privacy_level_options"
              :key="level"
              :value="level"
              :disabled="level === 'SELF_ONLY' && form.branded_content"
              :title="level === 'SELF_ONLY' && form.branded_content ? 'Branded content visibility cannot be set to private.' : ''"
            >
              {{ PRIVACY_LABELS[level] || level }}
            </option>
          </select>
        </label>

        <fieldset class="flex flex-wrap gap-4">
          <legend class="mb-1">Cho phép người xem</legend>
          <label><input v-model="form.allow_comment" type="checkbox" :disabled="creator.comment_disabled" /> Bình luận</label>
          <template v-if="isVideo">
            <label><input v-model="form.allow_duet" type="checkbox" :disabled="creator.duet_disabled" /> Duet</label>
            <label><input v-model="form.allow_stitch" type="checkbox" :disabled="creator.stitch_disabled" /> Stitch</label>
          </template>
        </fieldset>

        <div>
          <label><input v-model="form.commercial" type="checkbox" /> Bài này quảng bá thương hiệu, sản phẩm hoặc dịch vụ</label>
          <div v-if="form.commercial" class="mt-1 pl-5 space-y-1">
            <label class="block"><input v-model="form.your_brand" type="checkbox" /> Your brand (quảng bá chính bạn)</label>
            <label class="block">
              <input v-model="form.branded_content" type="checkbox" @change="toggleBranded" /> Branded content (quảng bá cho bên thứ ba)
            </label>
            <p v-if="commercialIncomplete" style="color: #facc15">
              You need to indicate if your content promotes yourself, a third party, or both.
            </p>
            <p v-if="label" style="color: var(--text-2)">{{ label }}</p>
          </div>
        </div>

        <label class="block"><input v-model="form.ai_generated" type="checkbox" /> Nội dung do AI tạo (gồm giọng đọc tổng hợp)</label>
        <label v-if="!isVideo" class="block"><input v-model="form.auto_add_music" type="checkbox" /> Để TikTok tự thêm nhạc gợi ý</label>
        <label class="block">
          Giờ gửi (giờ Việt Nam, để trống để gửi ngay)
          <input v-model="form.scheduled_at" type="datetime-local" class="input-field rounded-xl p-2 ml-2" />
        </label>
        <p v-if="data.findings.length" style="color: #facc15">
          Bài có mục đã được chấp nhận khi duyệt: {{ data.findings.map((f) => f.message).join('; ') }}
        </p>

        <p>
          By posting, you agree to TikTok's
          <template v-if="form.branded_content">
            <a :href="BRANDED_URL" target="_blank" rel="noopener noreferrer" class="underline">Branded Content Policy</a> and
          </template>
          <a :href="MUSIC_URL" target="_blank" rel="noopener noreferrer" class="underline">Music Usage Confirmation</a>
        </p>
        <label class="block"><input v-model="form.consent" type="checkbox" /> Tôi đồng ý tải bài này lên TikTok với các lựa chọn trên</label>
        <p style="color: var(--text-3)">
          Máy chủ phải đang chạy vào giờ gửi. Sau khi gửi, TikTok có thể mất vài phút xử lý trước khi bài hiện.
        </p>
        <button
          type="button"
          class="btn-primary px-5 py-2"
          :disabled="!canSend"
          :title="commercialIncomplete ? 'You need to indicate if your content promotes yourself, a third party, or both.' : ''"
          @click="send"
        >
          Lên lịch đăng
        </button>
      </div>
    </template>
  </section>
</template>
