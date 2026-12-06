<script setup>
import { computed, reactive, ref } from 'vue'
import { contentStudio, contentStudioError } from '../../../api/contentStudio'
import { SLOT_LABELS } from './labels'

const props = defineProps({ review: Object, defaults: Object })
const emit = defineEmits(['saved', 'cancel'])
const draft = props.review
const newSlide = () => ({ heading: '', body: '' })
const form = reactive({
  content_type: draft?.render.type ?? 'carousel',
  slot: props.defaults?.slot ?? 'tutorial',
  language: props.defaults?.language ?? 'vi',
  title: draft?.item.title ?? '',
  hook: draft?.item.hook ?? '',
  caption: draft?.item.caption ?? '',
  hashtags: (draft?.item.hashtags ?? []).join(' '),
  brief: '', proposed: '', clip_start: 0, clip_end: '', mock: false,
  source_ids: '', product_ids: '',
  slides: draft?.slides.length ? draft.slides.map(({ heading, body }) => ({ heading, body })) : [newSlide(), newSlide(), newSlide()],
  segments: draft?.segments.map(({ start, end, text }) => ({ start, end, text })) ?? [],
})
const busy = ref(false)
const error = ref('')
const notice = ref('')
const video = computed(() => form.content_type === 'video')
let requestId = ''
let previousPayload = ''

function ids(value) {
  return value.trim() ? value.trim().split(/[\s,]+/).map(Number) : []
}

async function save() {
  busy.value = true
  error.value = ''
  notice.value = ''
  try {
    const text = { title: form.title, hook: form.hook, caption: form.caption, hashtags: form.hashtags.trim().split(/\s+/).filter(Boolean) }
    let result
    if (draft) {
      const script = video.value ? { segments: form.segments } : { slides: form.slides }
      result = await contentStudio.editDraft(draft.item.id, { ...text, ...script, lock_version: draft.item.lock_version })
    } else {
      const payload = {
        content_type: form.content_type,
        slot: video.value ? 'tutorial' : form.slot,
        language: video.value ? 'vi' : form.language,
        brief: form.brief, mock: form.mock,
        source_ids: ids(form.source_ids), product_ids: ids(form.product_ids),
        proposed_publish_at: form.proposed ? new Date(form.proposed).toISOString().replace('.000Z', '+00:00') : null,
        ...(video.value
          ? { clip_start: form.clip_start, clip_end: form.clip_end === '' ? null : form.clip_end }
          : { ...text, slides: form.slides }),
      }
      const serialized = JSON.stringify(payload)
      if (serialized !== previousPayload) {
        requestId = crypto.randomUUID()
        previousPayload = serialized
      }
      result = await contentStudio.createDraft({ ...payload, request_id: requestId })
    }
    notice.value = `Đã nhận yêu cầu dựng. Mã lần chạy: ${result.data.run_id}`
    emit('saved', result.data)
  } catch (e) {
    error.value = contentStudioError(e)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <form class="space-y-4" @submit.prevent="save">
    <fieldset :disabled="busy" class="space-y-4">
      <div v-if="!draft" class="grid gap-3 sm:grid-cols-2">
        <label class="block">Định dạng
          <select v-model="form.content_type" class="input-field block w-full rounded-lg p-2">
            <option value="carousel">Carousel</option><option value="video">Video từ nguồn đã lưu</option>
          </select>
        </label>
        <label v-if="!video" class="block">Chuyên mục
          <select v-model="form.slot" class="input-field block w-full rounded-lg p-2">
            <option v-for="(label, slot) in SLOT_LABELS" :key="slot" :value="slot">{{ label }}</option>
          </select>
        </label>
        <label v-if="!video" class="block">Ngôn ngữ
          <select v-model="form.language" class="input-field block w-full rounded-lg p-2">
            <option value="vi">Tiếng Việt</option><option value="en">Tiếng Anh</option>
          </select>
        </label>
        <label class="block">Lịch đăng dự kiến (giờ thiết bị)
          <input v-model="form.proposed" type="datetime-local" class="input-field block w-full rounded-lg p-2">
        </label>
        <label class="block sm:col-span-2">Brief
          <textarea v-model="form.brief" required maxlength="2000" rows="2" class="input-field block w-full rounded-lg p-2" />
        </label>
        <label class="block">{{ video ? 'ID nguồn video' : 'ID nguồn tham khảo (cách nhau bằng dấu phẩy)' }}
          <input v-model="form.source_ids" :required="video" class="input-field block w-full rounded-lg p-2">
        </label>
        <label class="block">ID sản phẩm (cách nhau bằng dấu phẩy)
          <input v-model="form.product_ids" class="input-field block w-full rounded-lg p-2">
        </label>
        <template v-if="video">
          <label class="block">Giây bắt đầu
            <input v-model.number="form.clip_start" type="number" min="0" step="0.01" required class="input-field block w-full rounded-lg p-2">
          </label>
          <label class="block">Giây kết thúc
            <input v-model.number="form.clip_end" type="number" min="0.1" step="0.01" class="input-field block w-full rounded-lg p-2">
          </label>
        </template>
        <label class="block sm:col-span-2"><input v-model="form.mock" type="checkbox"> Bài giả lập, chỉ để kiểm thử</label>
      </div>
      <template v-if="draft || !video">
        <label class="block">Tiêu đề
          <input v-model="form.title" required maxlength="191" class="input-field block w-full rounded-lg p-2">
        </label>
        <label class="block">Câu mở đầu
          <input v-model="form.hook" maxlength="500" class="input-field block w-full rounded-lg p-2">
        </label>
        <label class="block">Caption
          <textarea v-model="form.caption" required maxlength="2200" rows="3" class="input-field block w-full rounded-lg p-2" />
        </label>
        <label class="block">Hashtag (cách nhau bằng khoảng trắng)
          <input v-model="form.hashtags" class="input-field block w-full rounded-lg p-2">
        </label>
      </template>
      <template v-if="!video">
        <fieldset v-for="(slide, index) in form.slides" :key="index" class="rounded-lg border border-current/15 p-3 space-y-2">
          <legend class="px-1">Slide {{ index + 1 }}</legend>
          <label class="block">Tiêu đề slide
            <input v-model="slide.heading" required maxlength="100" class="input-field block w-full rounded-lg p-2">
          </label>
          <label class="block">Nội dung slide
            <textarea v-model="slide.body" maxlength="280" rows="2" class="input-field block w-full rounded-lg p-2" />
          </label>
          <button type="button" class="btn-text" :disabled="form.slides.length <= 2" @click="form.slides.splice(index, 1)">Bỏ slide {{ index + 1 }}</button>
        </fieldset>
        <button type="button" class="btn-text" :disabled="form.slides.length >= 12" @click="form.slides.push(newSlide())">Thêm slide</button>
      </template>
      <fieldset v-for="(line, index) in form.segments" :key="'line-' + index" class="rounded-lg border border-current/15 p-3 space-y-2">
        <legend class="px-1">Lời thoại {{ index + 1 }}</legend>
        <div class="grid grid-cols-2 gap-2">
          <label>Giây bắt đầu <input v-model.number="line.start" type="number" step="0.001" min="0" required class="input-field block w-full rounded-lg p-2"></label>
          <label>Giây kết thúc <input v-model.number="line.end" type="number" step="0.001" min="0.001" required class="input-field block w-full rounded-lg p-2"></label>
        </div>
        <label class="block">Nội dung <textarea v-model="line.text" required rows="2" class="input-field block w-full rounded-lg p-2" /></label>
      </fieldset>
      <div class="flex gap-3">
        <button type="submit" class="btn-primary px-4 py-2">{{ draft ? 'Lưu và dựng lại' : 'Tạo bài và dựng' }}</button>
        <button v-if="draft" type="button" class="btn-text" @click="emit('cancel')">Thôi sửa</button>
      </div>
    </fieldset>
    <p v-if="error" role="alert" class="text-red-500">{{ error }}</p>
    <p v-if="notice" role="status" class="break-all">{{ notice }}</p>
  </form>
</template>
