<script setup>
import {ref,computed} from 'vue'
import Modal from '../common/Modal.vue'
import FormField from '../common/FormField.vue'
import Icon from '../common/Icon.vue'
import CourtCover from './CourtCover.vue'
import {createCourt,updateCourt} from '../../api'
import {useLocale} from '../../composables/useLocale'
const props=defineProps({court:{type:Object,default:null}})
const emit=defineEmits(['close','saved'])
const {locale}=useLocale(),tr=(vi,en)=>locale.value==='en'?en:vi
const defaults=()=>({name:'',address:'',district:'',price:50000,surfaces:'PVC',courts:4,status:'open',rating:4,phone:'',hours:'6:00 - 22:00',image:'',x:50,y:50,lat:21.0278,lng:105.8342})
const form=ref({...defaults(),...(props.court||{})}),saving=ref(false),error=ref('')
const options=computed(()=>[{value:'open',text:tr('Đang mở','Open'),color:'#35b78c'},{value:'busy',text:tr('Đông','Busy'),color:'#ed9c51'},{value:'closed',text:tr('Đóng','Closed'),color:'#d96b75'}])
const title=computed(()=>props.court?tr('Chỉnh sửa thông tin sân','Edit court'):tr('Thêm cơ sở sân','Add court'))
const fields=Object.keys(defaults())
async function save(){
 if(saving.value)return;error.value=''
 const data=Object.fromEntries(fields.map(k=>[k,form.value[k]]))
 if(!String(data.name||'').trim()||!String(data.address||'').trim()||!String(data.district||'').trim()||!String(data.surfaces||'').trim()){error.value=tr('Hãy điền tên, địa chỉ, quận và mặt sân.','Enter the name, address, district and surface.');return}
 if(!Number.isInteger(Number(data.price))||Number(data.price)<0||!Number.isInteger(Number(data.courts))||Number(data.courts)<1){error.value=tr('Giá và số sân phải là số hợp lệ.','Enter a valid price and court count.');return}
 for(const k of ['name','address','district','surfaces','phone','hours','image'])data[k]=String(data[k]??'').trim()
 data.image=data.image||null;data.phone=data.phone||null;data.hours=data.hours||null
 saving.value=true
 try{const result=props.court?await updateCourt(props.court.id,data):await createCourt(data);emit('saved',result)}
 catch(e){error.value=e?.response?.data?.message||tr('Không thể lưu thông tin sân. Hãy thử lại.','Could not save the court. Please try again.')}
 finally{saving.value=false}
}
function close(){if(!saving.value)emit('close')}
</script>
<template><Modal :title="title" wide panel-width="1440px" @close="close">
<p class="editor-intro">{{tr('Cập nhật dữ liệu hiển thị và thông tin vận hành của cơ sở sân.','Update venue information and operating details.')}}</p>
<form @submit.prevent="save" class="court-editor">
<div class="editor-top"><div class="editor-cover"><CourtCover :src="form.image||''" :name="form.name"/></div><div class="editor-identity"><div class="section-label"><span>01</span>{{tr('Ảnh bìa & nhận diện','Cover & identity')}}</div><FormField v-model="form.name" :label="tr('Tên sân','Court name')"/><FormField v-model="form.image" :label="tr('Đường dẫn ảnh bìa','Cover image URL')" placeholder="https://…"/><p class="help">{{tr('Ảnh xem trước tự cập nhật theo đường dẫn.','Preview updates from the URL.')}}</p></div></div>
<section class="editor-section"><div class="section-label"><span>02</span>{{tr('Thông tin vận hành','Operations')}}</div><div class="status-options" role="group" :aria-label="tr('Trạng thái sân','Court status')"><button v-for="opt in options" :key="opt.value" type="button" :aria-pressed="form.status===opt.value" :class="{selected:form.status===opt.value}" @click="form.status=opt.value"><i :style="{background:opt.color}"/>{{opt.text}}<Icon v-if="form.status===opt.value" name="check" :size="15"/></button></div><div class="fields"><FormField v-model="form.price" :label="tr('Giá/giờ (VND)','Hourly price (VND)')" type="number" min="0"/><FormField v-model="form.courts" :label="tr('Số sân','Number of courts')" type="number" min="1"/><FormField v-model="form.surfaces" :label="tr('Mặt sân','Surface')"/><FormField v-model="form.hours" :label="tr('Giờ mở cửa','Opening hours')"/><FormField v-model="form.phone" :label="tr('Điện thoại','Phone')"/><FormField v-model="form.rating" :label="tr('Đánh giá (0–5)','Rating (0–5)')" type="number" min="0" max="5" step="0.1"/></div></section>
<section class="editor-section"><div class="section-label"><span>03</span>{{tr('Địa chỉ & bản đồ','Address & map')}}</div><div class="fields"><div class="full-field"><FormField v-model="form.address" :label="tr('Địa chỉ','Address')"/></div><div class="full-field"><FormField v-model="form.district" :label="tr('Quận / huyện','District')"/></div><FormField v-model="form.lat" :label="tr('Vĩ độ (lat)','Latitude')" type="number" step="0.0000001" :min="-90" :max="90"/><FormField v-model="form.lng" :label="tr('Kinh độ (lng)','Longitude')" type="number" step="0.0000001" :min="-180" :max="180"/></div><p class="help">{{tr('Sao chép tọa độ từ vị trí sân trên bản đồ.','Copy the venue coordinates from the map.')}}</p></section>
<p v-if="error" class="editor-error" role="alert">{{error}}</p><div class="editor-actions"><button type="button" class="btn-ghost" @click="close" :disabled="saving">{{tr('Hủy','Cancel')}}</button><button type="submit" class="btn-primary" :disabled="saving"><Icon name="check" :size="18"/>{{saving?tr('Đang lưu…','Saving…'):tr('Lưu thông tin','Save changes')}}</button></div></form></Modal></template>
<style scoped>
.editor-intro{font-size:13px;color:var(--text-2);margin:-14px 0 18px}.court-editor{display:grid;gap:17px}.editor-top{display:grid;grid-template-columns:1.1fr 1fr;gap:16px;align-items:stretch;border:1px solid var(--line);border-radius:14px;padding:13px;background:var(--bg-1,var(--bg))}.editor-cover{height:200px;border-radius:10px;overflow:hidden}.editor-identity{min-width:0;display:grid;gap:10px;align-content:start}.section-label{font-size:13px;font-weight:750;display:flex;gap:8px;align-items:center;color:var(--text)}.section-label span{font-size:10px;color:var(--text-3);border:1px solid var(--line);border-radius:6px;padding:3px 6px}.editor-section{padding:13px 15px;border:1px solid var(--line);border-radius:14px;background:var(--bg-1,var(--bg));display:grid;gap:13px}.fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px}.full-field{grid-column:1/-1}.status-options{display:flex;flex-wrap:wrap;gap:8px}.status-options button{display:flex;align-items:center;gap:7px;padding:8px 12px;border:1px solid var(--line);color:var(--text-2);border-radius:8px;font-size:12px;background:var(--bg-2);cursor:pointer}.status-options button.selected{border-color:var(--text);color:var(--text);background:var(--accent-soft);font-weight:700}.status-options i{width:8px;height:8px;border-radius:50%}.help{font-size:11px;color:var(--text-3);margin:0;line-height:1.4}.editor-actions{display:flex;justify-content:flex-end;gap:10px;padding-top:5px}.editor-actions button{display:flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:11px 20px;border-radius:10px;cursor:pointer;font-weight:650;font-size:13px}.editor-actions button:disabled{opacity:.55;cursor:wait}.editor-error{background:#d96b7517;border:1px solid #d96b7566;color:#d96b75;font-size:12px;padding:10px;border-radius:9px;margin:0}@media(max-width:600px){.editor-top{grid-template-columns:1fr}.editor-cover{height:160px}.editor-section{padding:12px}.fields{gap:10px}.editor-actions button{flex:1}.editor-top{padding:11px}.status-options button{flex:1;justify-content:center;padding:8px 6px}}
@media(min-width:1000px){
  .court-editor{grid-template-columns:repeat(2,minmax(0,1fr));gap:22px}
  .editor-top,.editor-actions,.editor-error{grid-column:1/-1}
  .editor-top{grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);padding:20px;gap:26px}
  .editor-cover{height:260px}
  .editor-identity{gap:17px;align-content:center}
  .editor-section{padding:20px;gap:18px;align-content:start}
  .fields{gap:18px}
  .section-label{font-size:16px}
  .section-label span{font-size:12px}
  .editor-intro{font-size:15px;margin-bottom:24px}
  .status-options button{font-size:14px;padding:10px 14px}
  .help{font-size:13px}
  .editor-actions button{font-size:14px;min-height:48px;padding:12px 26px}
}
</style>