<script setup>
import {ref,watch} from 'vue'
import Icon from '../common/Icon.vue'
import {useLocale} from '../../composables/useLocale'
const props=defineProps({src:{type:String,default:''},name:{type:String,default:''}})
const {locale}=useLocale(),failed=ref(false)
watch(()=>props.src,()=>{failed.value=false})
</script>
<template><div class="court-cover"><img v-if="src&&!failed" :src="src" :alt="name" loading="lazy" decoding="async" @error="failed=true"><div v-else class="cover-empty"><Icon name="court" :size="34"/><span>{{locale==='en'?(failed?'Image unavailable':'No cover image'):(failed?'Ảnh chưa tải được':'Chưa có ảnh bìa')}}</span></div></div></template>
<style scoped>.court-cover{width:100%;height:100%;min-height:0;display:grid;place-items:center;overflow:hidden;background:var(--bg-2);position:relative}.court-cover img{display:block;width:100%;height:100%;object-fit:cover;transition:transform .35s ease}.cover-empty{display:flex;flex-direction:column;gap:8px;align-items:center;justify-content:center;color:var(--text-3);font-size:12px;text-align:center;padding:15px}.cover-empty svg{opacity:.55}@media(prefers-reduced-motion:reduce){.court-cover img{transition:none}}</style>