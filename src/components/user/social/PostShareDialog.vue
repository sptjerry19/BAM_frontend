<script setup>
import { ref, computed, onMounted } from 'vue'
import { social, socialError } from '../../../api/social'
import { useAuth } from '../../../composables/useAuth'
const props = defineProps({ post: Object, readOnly: Boolean })
const emit = defineEmits(['close','shared'])
const { user, isAuthenticated } = useAuth()
const dialog = ref(null), text = ref(''), audience = ref('public'), busy = ref(false), error = ref(''), copied = ref(false)
const conversations = ref([]), loading = ref(false), messageError = ref(''), selected = ref(null), sent = ref('')
const canShare = computed(()=>isAuthenticated.value && !props.readOnly && props.post.audience==='public' && !props.post.shared)
const canMessage = computed(()=>isAuthenticated.value && !props.readOnly && props.post.audience==='public')
const profileAvatar = ref(null)
const avatarUrl = computed(()=>user.value?.avatar || (String(user.value?.id)===String(props.post.author?.id) ? props.post.author?.avatar : null) || profileAvatar.value)
const link = computed(()=>location.origin+'/posts/'+props.post.id)
const hasNativeShare = typeof navigator.share === 'function'
const audiences = {public:'Công khai',friends:'Bạn bè',only_me:'Chỉ mình tôi'}
let messageId = null
onMounted(async()=>{
  dialog.value?.showModal()
  if(isAuthenticated.value && user.value?.id && !avatarUrl.value) social.get(`/profiles/${user.value.id}`).then(p=>{profileAvatar.value=p.avatar}).catch(()=>{})
  if(!canMessage.value) return
  loading.value=true
  try {
    const data=await social.get('/conversations',{page:1})
    conversations.value=(data.data||[]).filter(c=>c.peer && !c.blocked && c.status!=='pending')
  }catch(e){messageError.value=socialError(e)}
  finally{loading.value=false}
})
async function share() {
  if(!canShare.value || busy.value) return
  busy.value=true;error.value=''
  try{
    await social.post('/posts',{body:text.value,shared_post_id:props.post.id,audience:audience.value})
    emit('shared');emit('close')
  }catch(e){error.value=socialError(e)}
  finally{busy.value=false}
}
async function copy() {
  try{await navigator.clipboard.writeText(link.value);copied.value=true}
  catch(e){error.value=socialError(e)}
}
async function nativeShare(){
  if(!hasNativeShare) return
  try{await navigator.share({url:link.value,text:text.value||undefined})}
  catch(e){if(e.name!=='AbortError')error.value=socialError(e)}
}
function choose(c) {selected.value=c;messageId=null;sent.value=''}
async function send(){
  if(!selected.value || busy.value || !canMessage.value) return
  busy.value=true;error.value=''
  try{
    messageId ||= crypto.randomUUID()
    await social.post('/conversations/'+selected.value.id+'/messages',{body:[text.value.trim(),link.value].filter(Boolean).join('\n'),client_message_id:messageId,media_ids:[]})
    sent.value='Đã gửi cho '+selected.value.peer.name
    selected.value=null;messageId=null
  }catch(e){error.value=socialError(e)}
  finally{busy.value=false}
}
</script>
<template>
  <Teleport to="body">
    <dialog ref="dialog" class="share-dialog" aria-labelledby="share-title" @cancel.prevent="!busy && emit('close')" @click.self="!busy && emit('close')">
      <div class="share-panel">
        <header class="share-header"><h2 id="share-title">Chia sẻ</h2><button type="button" class="share-close" aria-label="Đóng" :disabled="busy" @click="emit('close')">×</button></header>
        <div class="share-scroll">
          <form v-if="canShare" class="share-compose" @submit.prevent="share">
            <div class="share-person">
              <img v-if="avatarUrl" :src="avatarUrl" alt="" /><span v-else class="share-avatar-fallback">{{ user?.name?.slice(0,1) || '?' }}</span>
              <div class="share-person-data"><strong>{{ user?.name || 'Tài khoản của bạn' }}</strong><div class="share-chips"><span class="share-chip">Bảng feed</span><label class="share-chip share-audience"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a18 18 0 0 1 0 18M12 3a18 18 0 0 0 0 18"/></svg><select v-model="audience" aria-label="Quyền riêng tư chia sẻ"><option v-for="(label,key) in audiences" :key="key" :value="key">{{label}}</option></select></label></div></div>
            </div>
            <textarea v-model="text" maxlength="10000" placeholder="Hãy nói gì đó về nội dung này..." aria-label="Nội dung chia sẻ" rows="3" />
            <button class="share-publish" type="submit" :disabled="busy">{{ busy ? 'Đang xử lý…' : 'Chia sẻ ngay' }}</button>
          </form>
          <p v-else class="share-note">{{ post.audience==='public' ? 'Bạn có thể chia sẻ liên kết của bài viết.' : 'Bài viết giới hạn người xem. Liên kết không thay đổi quyền truy cập.' }}</p>
          <section v-if="canMessage" class="share-section">
            <h3>Gửi bằng Tin nhắn</h3>
            <p v-if="loading" class="share-note">Đang tải cuộc trò chuyện…</p>
            <p v-else-if="messageError" class="share-note">{{ messageError }}</p>
            <div v-else-if="conversations.length" class="share-people">
              <button v-for="c in conversations" :key="c.id" type="button" class="share-person-button" :aria-label="'Chọn '+c.peer.name" :class="{selected:selected?.id===c.id}" @click="choose(c)">
                <img v-if="c.peer.avatar" :src="c.peer.avatar" alt="" /><span v-else class="share-peer-fallback">{{ c.peer.name?.slice(0,1) }}</span><span class="share-peer-name">{{ c.peer.name }}</span>
              </button>
            </div>
            <p v-else class="share-note">Bạn chưa có cuộc trò chuyện để gửi.</p>
            <div v-if="selected" class="share-send"><div><strong>{{ selected.peer.name }}</strong><small>Gửi liên kết bài viết{{text.trim()?' và lời nhắn':''}}</small></div><button type="button" class="btn-ghost" @click="selected=null">Hủy</button><button type="button" class="share-publish" :disabled="busy" @click="send">Gửi</button></div>
            <p v-if="sent" role="status" class="share-success">{{sent}}</p>
          </section>
          <section class="share-section">
            <h3>Chia sẻ lên</h3>
            <div class="share-methods">
              <RouterLink v-if="canMessage" to="/messages" class="share-method" @click="emit('close')"><span class="share-method-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 11a8.7 8.7 0 0 1-9 9 9.6 9.6 0 0 1-4-.9L3 21l1.5-4.9A9 9 0 1 1 21 11Z"/><path d="m7 13 4-4 3 3 3-3"/></svg></span><span>Tin nhắn</span></RouterLink>
              <button type="button" class="share-method" @click="copy"><span class="share-method-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m10 13 4-4m-6 8-2 2a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m4-2 2-2a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0" transform="translate(1 0)"/></svg></span><span>{{ copied ? 'Đã sao chép' : 'Sao chép liên kết' }}</span></button>
              <button v-if="hasNativeShare && post.audience==='public'" type="button" class="share-method" @click="nativeShare"><span class="share-method-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 16V4m-5 5 5-5 5 5M4 14v6h16v-6"/></svg></span><span>Ứng dụng khác</span></button>
            </div>
          </section>
          <p v-if="error" role="alert" class="share-error">{{error}}</p>
        </div>
      </div>
    </dialog>
  </Teleport>
</template>
<style scoped>
.share-dialog{position:fixed;inset:0;margin:auto;width:min(540px,calc(100vw - 24px));max-width:none;max-height:90dvh;padding:0;color:var(--text);background:var(--bg);border:1px solid var(--line);border-radius:12px;overflow:hidden;box-shadow:0 20px 75px #0007}
.share-dialog::backdrop{background:#0008}
.share-panel{display:flex;flex-direction:column;max-height:90dvh}
.share-header{flex:none;position:relative;display:flex;align-items:center;justify-content:center;padding:17px 50px;border-bottom:1px solid var(--line)}
.share-header h2{font-size:21px;font-weight:800}
.share-close{position:absolute;right:13px;top:50%;transform:translateY(-50%);display:grid;place-items:center;background:var(--bg-2);color:var(--text-2);border-radius:50%;width:36px;height:36px;font-size:28px;cursor:pointer;line-height:1}
.share-close:hover{background:var(--line)}
.share-scroll{overflow-y:auto;min-height:0;overscroll-behavior:contain}
.share-compose{padding:16px}
.share-person{display:flex;align-items:center;gap:10px}
.share-person>img,.share-avatar-fallback{width:44px;height:44px;border-radius:50%;object-fit:cover;background:var(--bg-2);display:grid;place-items:center;font-weight:800;flex:none}
.share-person-data{min-width:0}
.share-person-data strong{font-size:15px}
.share-chips{display:flex;gap:6px;margin-top:4px}
.share-chip{display:flex;align-items:center;gap:4px;padding:4px 8px;border-radius:5px;background:var(--bg-2);color:var(--text-2);font-size:12px;font-weight:650}
.share-chip svg{width:13px;height:13px}
.share-audience select{background:transparent;cursor:pointer;color:inherit;border:0}
.share-audience option{background:var(--bg);color:var(--text)}
.share-compose textarea{resize:vertical;min-height:78px;width:100%;padding:16px 0;border:0;background:transparent;color:var(--text);font-size:17px;outline:none}
.share-publish{width:100%;border-radius:7px;background:#1877f2;color:white;padding:10px 18px;font-weight:700;cursor:pointer;transition:filter .15s}
.share-publish:hover{filter:brightness(1.13)}
.share-publish:disabled{opacity:.55;cursor:not-allowed}
.share-section{border-top:1px solid var(--line);padding:16px}
.share-section h3{font-size:17px;font-weight:800;margin-bottom:12px}
.share-note{font-size:13px;color:var(--text-3);padding:4px 0}
.share-scroll>.share-note{padding:16px}
.share-people,.share-methods{display:flex;gap:10px;align-items:flex-start;overflow-x:auto;scrollbar-width:thin;padding:2px 0 5px}
.share-person-button,.share-method{display:flex;flex:0 0 76px;flex-direction:column;align-items:center;gap:7px;text-align:center;font-size:12px;cursor:pointer;color:var(--text-2);border-radius:8px;padding:6px 3px;transition:background .15s,transform .15s}
.share-person-button:hover,.share-method:hover,.share-person-button.selected{background:var(--bg-2);transform:translateY(-2px)}
.share-person-button img,.share-peer-fallback,.share-method-icon{width:55px;height:55px;border-radius:50%;object-fit:cover;background:var(--bg-2);display:grid;place-items:center;flex:none;font-size:22px;font-weight:700}
.share-person-button.selected .share-peer-fallback,.share-person-button.selected img{outline:2px solid #1877f2;outline-offset:2px}
.share-peer-name{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.share-method-icon svg{width:24px;height:24px}
.share-send{display:flex;gap:8px;align-items:center;padding-top:14px}.share-send div{flex:1;min-width:0}.share-send small{display:block;color:var(--text-3);font-size:12px}.share-send button{width:auto;padding:7px 16px;border-radius:7px}
.share-success{font-size:13px;color:#35b67a;margin-top:8px}
.share-error{color:#e05252;padding:0 16px 12px;font-size:13px}
@media(max-width:480px){.share-dialog{max-height:94dvh}.share-panel{max-height:94dvh}.share-person-button,.share-method{flex-basis:67px}.share-compose textarea{font-size:16px}}
</style>