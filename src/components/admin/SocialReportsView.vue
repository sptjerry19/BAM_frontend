<script setup>
import { ref, onMounted } from 'vue'
import { social, socialError } from '../../api/social'
import '../../styles/social.css'
const items = ref([]),
  page = ref(1),
  more = ref(false),
  error = ref('')
async function load() {
  try {
    const data = await social.get('/social-reports', { page: page.value })
    items.value = data.data
    more.value = !!data.next_page_url
  } catch (e) {
    error.value = socialError(e)
  }
}
async function review(id, status) {
  try {
    await social.patch(`/social-reports/${id}`, { status })
    await load()
  } catch (e) {
    error.value = socialError(e)
  }
}
onMounted(load)
</script>
<template>
  <section class="admin-page reports-manager">
    <h1 class="page-title mt-2 mb-8">Báo cáo cộng đồng</h1>
    <p v-if="error" class="text-red-400 mb-4">{{ error }}</p>
    <article v-for="r in items" :key="r.id" class="surface report-card mb-4">
      <header class="flex justify-between">
        <h2 class="font-heading font-bold text-xl">{{ r.subject_type }} #{{ r.subject_id }}</h2>
        <span class="text-sm">{{ r.status }}</span>
      </header>
      <p class="mt-3 text-sm whitespace-pre-wrap">{{ r.reason }}</p>
      <p class="mt-2 text-xs text-[var(--text-3)]">
        Người báo cáo #{{ r.user_id }} ·
        {{ new Date(r.created_at).toLocaleString('vi-VN') }}
      </p>
      <div class="report-actions flex gap-3 mt-5">
        <button class="btn-ghost report-action" @click="review(r.id, 'reviewed')">
          Đã xem xét</button
        ><button class="btn-ghost report-action" @click="review(r.id, 'dismissed')">
          Bỏ qua
        </button>
      </div>
    </article>
    <p v-if="!items.length" class="text-sm">Chưa có báo cáo.</p>
    <div class="report-pagination flex justify-between mt-5">
      <button
        :disabled="page === 1"
        @click="
          ($event) => {
            page--
            load()
          }
        "
      >
        Trước</button
      ><button
        :disabled="!more"
        @click="
          ($event) => {
            page++
            load()
          }
        "
      >
        Sau
      </button>
    </div>
  </section>
</template>
<style scoped>
.report-card{padding:26px;border-radius:16px;min-height:170px}.report-card p{font-size:15px;line-height:1.6}.report-card header span{font-size:13px;padding:6px 10px;border:1px solid var(--line);border-radius:8px;color:var(--text-2)}.report-action,.report-pagination button{padding:11px 19px;font-weight:650;border-radius:10px;min-height:44px;cursor:pointer;border:1px solid var(--line)}.report-pagination button:disabled{opacity:.35;cursor:not-allowed}.reports-manager>p.text-sm{border:1px solid var(--line);border-radius:16px;padding:60px 24px;text-align:center;color:var(--text-2)}@media(max-width:640px){.report-card{padding:17px}}
</style>