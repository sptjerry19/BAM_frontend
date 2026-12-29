<script setup>
import { computed, ref } from 'vue'
import { social, socialError } from '../../../api/social'
import { useAuth } from '../../../composables/useAuth'
import { getMe } from '../../../api'
const props = defineProps({ profile: Object })
const emit = defineEmits(['saved'])
const { replaceUser } = useAuth()
const categories = [
  { id:'overview', title:'Giới thiệu', fields:['bio','city','work','education','club'] },
  { id:'personal', title:'Thông tin cá nhân', fields:['city','name','username'] },
  { id:'work', title:'Công việc', fields:['work'] },
  { id:'education', title:'Trình độ học vấn', fields:['education'] },
  { id:'interests', title:'Sở thích', fields:['interests'] },
  { id:'website', title:'Liên kết', fields:['website'] },
  { id:'sport', title:'Hồ sơ cầu lông', fields:['handed','playing_style','club'] },
  { id:'privacy', title:'Quyền riêng tư', fields:[] },
  { id:'account', title:'Thông tin tài khoản', fields:[] },
]
const labels = {name:'Họ tên',username:'Tên người dùng',bio:'Tiểu sử',city:'Thành phố hiện tại',work:'Công việc',education:'Trình độ học vấn',website:'Liên kết',interests:'Sở thích',handed:'Tay thuận',playing_style:'Lối chơi',club:'Câu lạc bộ'}
const icons = {name:'♙',username:'@',bio:'✎',city:'⌖',work:'▣',education:'◇',website:'↗',interests:'♡',handed:'✋',playing_style:'↝',club:'♟'}
const privacyLabels = {about:'Thông tin giới thiệu',email:'Email',phone:'Điện thoại',equipment:'Trang bị',friends:'Danh sách bạn bè'}
const scopeLabels = {public:'Công khai',friends:'Bạn bè',only_me:'Chỉ mình tôi'}
const selected = ref('overview'), editing = ref(''), draft = ref(''), busy = ref(false), error = ref('')
const group = computed(()=> categories.find(c=>c.id===selected.value))
function select(id) { selected.value=id; editing.value=''; error.value='' }
function display(key) { const value=props.profile[key]; return key==='handed' ? ({left:'Trái',right:'Phải',both:'Cả hai'}[value] || '') : value }
function privacyValue(key) { return props.profile.privacy?.[key] || (['email','phone'].includes(key) ? 'only_me':'public') }
function edit(key, isPrivacy=false) { editing.value=key; draft.value=isPrivacy?privacyValue(key):props.profile[key]||'';error.value='' }
async function save(key, isPrivacy=false) {
  if(busy.value) return
  busy.value=true;error.value=''
  try {
    if(isPrivacy) {
      const privacy=Object.fromEntries(Object.keys(privacyLabels).map(k=>[k,privacyValue(k)]))
      privacy[key]=draft.value
      await social.patch('/me/privacy',privacy)
    } else await social.patch('/me/profile',{[key]:draft.value})
    replaceUser(await getMe())
    emit('saved')
    editing.value=''
  } catch(e){error.value=socialError(e)}
  finally{busy.value=false}
}
</script>
<template>
  <section class="surface profile-about">
    <aside class="profile-about-menu" aria-label="Danh mục thông tin">
      <h2>Giới thiệu</h2>
      <button v-for="c in categories" :key="c.id" type="button" :class="{selected:c.id===selected}" :aria-current="c.id===selected?'page':undefined" @click="select(c.id)">{{ c.title }}</button>
    </aside>
    <div class="profile-about-content">
      <h3>{{ group.title }}</h3>
      <template v-if="selected==='privacy'">
        <p class="profile-about-desc">Chọn người có thể xem thông tin của bạn.</p>
        <div v-for="(label,key) in privacyLabels" :key="key" class="profile-about-row">
          <div class="profile-about-icon">◉</div>
          <div class="profile-about-data"><span>{{ label }}</span><small>{{ scopeLabels[privacyValue(key)] }}</small>
            <form v-if="editing===key" class="profile-about-form" @submit.prevent="save(key,true)">
              <select v-model="draft" class="social-input"><option v-for="(name,value) in scopeLabels" :key="value" :value="value">{{ name }}</option></select>
              <div class="profile-about-actions"><button type="button" class="btn-ghost" @click="editing=''">Hủy</button><button type="submit" class="btn-primary" :disabled="busy">Lưu</button></div>
            </form>
          </div>
          <button v-if="editing!==key" class="profile-about-pencil" type="button" :aria-label="'Chỉnh sửa '+label" @click="edit(key,true)">✎</button>
        </div>
      </template>
      <template v-else-if="selected==='account'">
        <p class="profile-about-desc">Quản lý email, điện thoại và mật khẩu trong cài đặt tài khoản.</p>
        <RouterLink to="/settings/account" class="btn-text">Mở cài đặt tài khoản →</RouterLink>
      </template>
      <template v-else>
        <div v-for="key in group.fields" :key="key" class="profile-about-row">
          <span class="profile-about-icon" aria-hidden="true">{{ icons[key] }}</span>
          <div class="profile-about-data">
            <span>{{ labels[key] }}</span>
            <p v-if="editing!==key" :class="{'profile-about-empty':!display(key)}">{{ display(key)||'Chưa cập nhật' }}</p>
            <form v-else class="profile-about-form" @submit.prevent="save(key)">
              <textarea v-if="key==='bio'" v-model="draft" class="social-input" rows="4" maxlength="500" :aria-label="labels[key]" />
              <select v-else-if="key==='handed'" v-model="draft" class="social-input" :aria-label="labels[key]"><option value="">Chưa chọn</option><option value="left">Trái</option><option value="right">Phải</option><option value="both">Cả hai</option></select>
              <input v-else v-model="draft" class="social-input" :type="key==='website'?'url':'text'" :required="key==='name'" :maxlength="key==='username'?50:255" :aria-label="labels[key]" />
              <div class="profile-about-actions"><button type="button" class="btn-ghost" @click="editing=''">Hủy</button><button type="submit" class="btn-primary" :disabled="busy">Lưu</button></div>
            </form>
          </div>
          <button v-if="editing!==key" class="profile-about-pencil" type="button" :aria-label="'Chỉnh sửa '+labels[key]" @click="edit(key)">✎</button>
        </div>
      </template>
      <p v-if="error" role="alert" class="text-red-400 text-sm">{{ error }}</p>
    </div>
  </section>
</template>
<style scoped>
.profile-about{display:grid;grid-template-columns:minmax(210px,25%) minmax(0,1fr);overflow:hidden;min-height:460px}
.profile-about-menu{display:flex;flex-direction:column;gap:4px;padding:18px 10px;border-right:1px solid var(--line)}
.profile-about-menu h2{font-size:21px;font-weight:800;margin:0 10px 8px}
.profile-about-menu button{width:100%;text-align:left;padding:12px 10px;border-radius:8px;color:var(--text-2);font-size:15px;font-weight:600;cursor:pointer}
.profile-about-menu button:hover{background:var(--bg-2)}
.profile-about-menu button.selected{background:color-mix(in srgb,#1877f2 15%,var(--bg));color:#4191ff}
.profile-about-content{min-width:0;padding:24px 30px}
.profile-about-content h3{font-size:19px;font-weight:800;margin-bottom:14px}
.profile-about-desc{font-size:14px;color:var(--text-3);margin-bottom:12px}
.profile-about-row{display:flex;gap:14px;align-items:flex-start;padding:15px 0;border-bottom:1px solid var(--line)}
.profile-about-row:last-of-type{border-bottom:0}
.profile-about-icon{flex:none;width:34px;display:grid;place-items:center;font-size:22px;color:var(--text-3)}
.profile-about-data{flex:1;min-width:0;font-size:15px}
.profile-about-data>span{font-weight:650}
.profile-about-data p,.profile-about-data small{display:block;margin-top:5px;color:var(--text-2);overflow-wrap:anywhere}
.profile-about-data .profile-about-empty{color:var(--text-3)}
.profile-about-pencil{width:36px;height:36px;display:grid;place-items:center;flex:none;background:var(--bg-2);border-radius:50%;font-size:19px;color:var(--text-2);cursor:pointer}
.profile-about-pencil:hover{background:var(--line)}
.profile-about-form{margin-top:10px;max-width:640px}
.profile-about-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:10px}
.profile-about-actions button{padding:8px 18px;border-radius:8px;font-weight:650}
@media(max-width:640px){.profile-about{grid-template-columns:1fr;min-height:0}.profile-about-menu{flex-direction:row;overflow-x:auto;align-items:center;border-right:0;border-bottom:1px solid var(--line);padding:8px}.profile-about-menu h2{display:none}.profile-about-menu button{width:auto;white-space:nowrap}.profile-about-content{padding:18px}.profile-about-row{gap:8px}}
</style>