<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { social, socialError, uploadSocialMedia } from '../../../api/social'
import { useAuth } from '../../../composables/useAuth'
import { getMe } from '../../../api'
const props = defineProps({ profile: Object, purpose: String })
const emit = defineEmits(['saved', 'close'])
const { replaceUser } = useAuth()
const dialog = ref(null), file = ref(null), preview = ref(''), busy = ref(false), error = ref('')
const position = ref(props.profile.cover_position ?? 50)
const avatar = computed(() => props.purpose === 'avatar')
const source = computed(() => preview.value || props.profile[props.purpose])
onMounted(() => dialog.value?.showModal())
onBeforeUnmount(() => { if (preview.value) URL.revokeObjectURL(preview.value) })
function pick(event) {
  const chosen = event.target.files?.[0]
  event.target.value = ''
  if (!chosen) return
  if (preview.value) URL.revokeObjectURL(preview.value)
  if (avatar.value) resetAvatar()
  file.value = chosen
  preview.value = URL.createObjectURL(chosen)
}
const dragging = ref(false)
let drag = null
function startCoverDrag(event) {
  if (avatar.value || busy.value || !source.value || (event.pointerType === 'mouse' && event.button !== 0)) return
  const frame = event.currentTarget
  const img = frame.querySelector('img')
  if (!img?.naturalWidth || !img.naturalHeight) return
  const width = frame.clientWidth, height = frame.clientHeight
  const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight)
  const overflow = img.naturalHeight * scale - height
  if (overflow <= 1) return
  event.preventDefault()
  frame.setPointerCapture(event.pointerId)
  drag = { id: event.pointerId, startY: event.clientY, startValue: Number(position.value), overflow }
  dragging.value = true
}
function moveCoverDrag(event) {
  if (!drag || drag.id !== event.pointerId) return
  position.value = Math.round(Math.max(0, Math.min(100, drag.startValue - (event.clientY - drag.startY) * 100 / drag.overflow)))
}
function endCoverDrag(event) {
  if (!drag || drag.id !== event.pointerId) return
  if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  drag = null
  dragging.value = false
}

const avatarZoom = ref(1), avatarX = ref(50), avatarY = ref(50)
const avatarRatio = ref(1)
const avatarDirty = computed(() => avatarZoom.value !== 1 || avatarX.value !== 50 || avatarY.value !== 50)
const avatarPreviewStyle = computed(() => {
  const w = Math.max(1, avatarRatio.value) * avatarZoom.value * 100
  const h = Math.max(1, 1 / avatarRatio.value) * avatarZoom.value * 100
  return { width: w+'%', height: h+'%', left: -(w-100)*avatarX.value/100+'%', top: -(h-100)*avatarY.value/100+'%' }
})
function avatarLoaded(event) {
  const img = event.target
  if (avatar.value && img.naturalHeight) avatarRatio.value = img.naturalWidth / img.naturalHeight
}
function resetAvatar() {
  avatarZoom.value = 1
  avatarX.value = 50
  avatarY.value = 50
}
function startAvatarDrag(event) {
  if (busy.value || !source.value || (event.pointerType === 'mouse' && event.button !== 0)) return
  const frame = event.currentTarget
  const size = frame.clientWidth
  const ox = (Math.max(1,avatarRatio.value)*avatarZoom.value-1)*size
  const oy = (Math.max(1,1/avatarRatio.value)*avatarZoom.value-1)*size
  if (ox <= 1 && oy <= 1) return
  event.preventDefault()
  frame.setPointerCapture(event.pointerId)
  drag = { id:event.pointerId, startX:event.clientX, startY:event.clientY, x:avatarX.value, y:avatarY.value, ox, oy }
  dragging.value = true
}
function moveAvatarDrag(event) {
  if (!drag || drag.id !== event.pointerId) return
  if (drag.ox > 1) avatarX.value = Math.max(0,Math.min(100,drag.x-(event.clientX-drag.startX)*100/drag.ox))
  if (drag.oy > 1) avatarY.value = Math.max(0,Math.min(100,drag.y-(event.clientY-drag.startY)*100/drag.oy))
}
async function cropAvatarFile() {
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.src = source.value
  try { await img.decode() } catch { throw { api:{message:'Không thể đọc ảnh hiện tại để căn chỉnh. Hãy tải ảnh lên lại.'} } }
  const crop = Math.min(img.naturalWidth,img.naturalHeight)/avatarZoom.value
  const x = (img.naturalWidth-crop)*avatarX.value/100
  const y = (img.naturalHeight-crop)*avatarY.value/100
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = Math.min(768,Math.max(1,Math.round(crop)))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas unavailable')
  ctx.drawImage(img,x,y,crop,crop,0,0,canvas.width,canvas.height)
  const blob = await new Promise((resolve,reject) => canvas.toBlob(b=>b?resolve(b):reject(new Error('Crop failed')),'image/png'))
  return new File([blob],'avatar-cropped.png',{type:'image/png'})
}

async function save() {
  if (busy.value || (!file.value && avatar.value && !avatarDirty.value)) return
  busy.value = true
  error.value = ''
  try {
    if (avatar.value && avatarDirty.value) await uploadSocialMedia(await cropAvatarFile(), props.purpose)
    else if (file.value) await uploadSocialMedia(file.value, props.purpose)
    if (!avatar.value) await social.patch('/me/profile', { cover_position: Number(position.value) })
    replaceUser(await getMe())
    emit('saved')
    emit('close')
  } catch (e) { error.value = socialError(e) }
  finally { busy.value = false }
}
async function remove() {
  busy.value = true
  error.value = ''
  try {
    await social.delete('/me/profile-image/' + props.purpose)
    replaceUser(await getMe())
    emit('saved')
    emit('close')
  } catch(e) { error.value = socialError(e) }
  finally { busy.value = false }
}
</script>
<template>
  <Teleport to="body">
    <dialog ref="dialog" class="image-editor" aria-labelledby="image-editor-title" @cancel.prevent="!busy && emit('close')" @click.self="!busy && emit('close')">
      <div class="image-editor-panel">
        <header><h2 id="image-editor-title">{{ avatar ? 'Cập nhật ảnh đại diện' : 'Cập nhật ảnh bìa' }}</h2><button type="button" class="image-close" aria-label="Đóng" :disabled="busy" @click="emit('close')">×</button></header>
        <div class="image-body">
          <label class="image-upload" :class="{'is-busy':busy}">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"/></svg>
            Tải ảnh lên<input type="file" class="sr-only" accept="image/jpeg,image/png,image/webp,image/gif" :disabled="busy" @change="pick" />
          </label>
          <div :class="['image-preview', avatar ? 'image-preview-avatar' : 'image-preview-cover', { 'image-cover-draggable': !avatar && source, 'image-avatar-draggable': avatar && source, 'is-dragging': dragging }]" @pointerdown="avatar ? startAvatarDrag($event) : startCoverDrag($event)" @pointermove="avatar ? moveAvatarDrag($event) : moveCoverDrag($event)" @pointerup="endCoverDrag" @pointercancel="endCoverDrag" @lostpointercapture="endCoverDrag">
            <img v-if="source" draggable="false" :src="source" :alt="avatar ? 'Ảnh đại diện xem trước' : 'Ảnh bìa xem trước'" :style="avatar ? avatarPreviewStyle : {objectPosition:'center '+position+'%'}" @load="avatarLoaded"/>
            <span v-else>{{ avatar ? profile.name?.slice(0,1) : 'Chưa có ảnh bìa' }}</span>
          </div>
          <div v-if="!avatar && source" class="cover-position-controls"><p>Kéo ảnh lên hoặc xuống để căn vị trí.</p><label class="image-position">Vị trí ảnh bìa<input v-model.number="position" type="range" min="0" max="100" /><span>{{ position }}%</span></label></div>
          <div v-if="avatar && source" class="cover-position-controls">
            <p>Phóng to rồi kéo ảnh theo ý bạn để căn khung tròn.</p>
            <label class="image-position">Thu phóng<input v-model.number="avatarZoom" type="range" min="1" max="3" step="0.05" aria-label="Thu phóng ảnh đại diện" /><span>{{ Math.round(avatarZoom*100) }}%</span></label>
            <button v-if="avatarDirty" type="button" class="image-reset" @click="resetAvatar">Đặt lại</button>
          </div>
          <p v-if="error" role="alert" class="text-red-400 text-sm">{{ error }}</p>
        </div>
        <footer>
          <button v-if="profile[purpose]" type="button" class="image-remove" :disabled="busy" @click="remove">Xóa ảnh</button>
          <button type="button" class="btn-ghost image-cancel" :disabled="busy" @click="emit('close')">Hủy</button>
          <button type="button" class="btn-primary image-save" :disabled="busy || (!file && (!source || (avatar ? !avatarDirty : Number(position) === Number(profile.cover_position ?? 50))))" @click="save">{{ busy ? 'Đang xử lý…' : 'Lưu' }}</button>
        </footer>
      </div>
    </dialog>
  </Teleport>
</template>
<style scoped>
.image-editor{position:fixed;inset:0;margin:auto;padding:0;width:min(700px,calc(100vw - 24px));max-width:none;max-height:92dvh;overflow:auto;border:1px solid var(--line);border-radius:12px;background:var(--bg);color:var(--text);box-shadow:0 20px 70px #0006}
.image-editor::backdrop{background:#0008;backdrop-filter:blur(2px)}
.image-editor header{position:relative;display:flex;align-items:center;justify-content:center;min-height:62px;border-bottom:1px solid var(--line);padding:12px 52px}
.image-editor h2{font-size:20px;font-weight:800;text-align:center}
.image-close{position:absolute;right:14px;border-radius:50%;background:var(--bg-2);width:36px;height:36px;font-size:27px;line-height:1;cursor:pointer;color:var(--text-2)}
.image-body{padding:18px;display:grid;gap:18px}
.image-upload{display:flex;align-items:center;justify-content:center;gap:10px;background:color-mix(in srgb,#1877f2 14%,var(--bg));color:#4191ff;font-weight:700;padding:13px;border-radius:8px;cursor:pointer}
.image-upload:hover{background:color-mix(in srgb,#1877f2 22%,var(--bg))}
.image-upload.is-busy{opacity:.5;pointer-events:none}
.image-preview{overflow:hidden;background:var(--bg-2);display:grid;place-items:center;color:var(--text-3);border:1px solid var(--line)}
.image-preview img{width:100%;height:100%;object-fit:cover}
.image-preview-avatar{width:min(290px,70vw);aspect-ratio:1;border-radius:50%;margin:0 auto;font-size:65px;font-weight:800}
.image-preview-cover{width:100%;aspect-ratio:2.9;border-radius:8px}
.image-position{display:flex;align-items:center;gap:18px;color:var(--text-3);font-size:14px}
.image-position input{flex:1;min-width:0;accent-color:#1877f2}
.image-editor footer{border-top:1px solid var(--line);padding:14px 18px;display:flex;gap:10px;justify-content:flex-end;align-items:center}
.image-remove{margin-right:auto;color:#d76868;font-size:14px;cursor:pointer}
.image-save,.image-cancel{padding:10px 22px;border-radius:8px;font-weight:700}
.image-save:disabled{opacity:.5;cursor:not-allowed}
@media(max-width:600px){.image-editor h2{font-size:17px}.image-body{padding:14px}.image-editor footer{padding:12px 14px}}
.image-preview-cover{position:relative;grid-template-columns:minmax(0,1fr)}
.image-preview-cover img{position:absolute;inset:0;pointer-events:none;user-select:none;-webkit-user-drag:none}
.image-cover-draggable{cursor:grab;touch-action:none;user-select:none}
.image-cover-draggable.is-dragging{cursor:grabbing}
.cover-position-controls p{font-size:13px;color:var(--text-3);margin-bottom:8px}
.image-position input{cursor:ew-resize}
.image-position span{min-width:42px;text-align:right;font-variant-numeric:tabular-nums}
.image-preview-avatar{position:relative}
.image-preview-avatar img{position:absolute;max-width:none;max-height:none;object-fit:fill;pointer-events:none;user-select:none;-webkit-user-drag:none}
.image-avatar-draggable{cursor:grab;touch-action:none;user-select:none}
.image-avatar-draggable.is-dragging{cursor:grabbing}
.image-reset{margin-top:9px;font-size:13px;color:var(--text-2);cursor:pointer;text-decoration:underline}
</style>
