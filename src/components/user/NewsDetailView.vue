<script setup>
/**
 * News article detail — data from /api/news/:id
 */
import { ref, watch, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import NewsArticleContent from './NewsArticleContent.vue'
import { getNewsItem, getNewsList } from '../../api'

const route = useRoute()
const router = useRouter()

const article = ref(null)
const related = ref([])
const loading = ref(true)
const loadError = ref('')


async function loadRelated(item) {
  try {
    const params = { per_page: 6 }
    if (item.category_id) params.category_id = item.category_id
    const res = await getNewsList(params)
    related.value = res.data.filter((n) => String(n.id) !== String(item.id)).slice(0, 3)
  } catch {
    related.value = []
  }
}

async function loadArticle(id) {
  loading.value = true
  loadError.value = ''
  article.value = null
  related.value = []
  try {
    const data = await getNewsItem(id)
    article.value = data
    document.title = data?.title ? `${data.title} — JBadminton` : 'Tin tức — JBadminton'
    await loadRelated(data)
  } catch {
    article.value = null
    loadError.value = 'Không tìm thấy bài viết'
    document.title = 'Tin tức — JBadminton'
  } finally {
    loading.value = false
  }
}

watch(
  () => route.params.id,
  (id) => {
    if (id) loadArticle(id)
  },
)

onMounted(() => {
  if (route.params.id) loadArticle(route.params.id)
})
</script>

<template>
  <div v-if="loading" class="pb-16">
    <div class="skeleton min-h-[52vw] sm:min-h-[420px] md:min-h-[520px]" />
    <div class="shell mt-10 max-w-[68ch] space-y-4">
      <div class="skeleton h-4 w-1/4" />
      <div class="skeleton h-8 w-3/4" />
      <div class="skeleton h-24 w-full" />
      <div class="skeleton h-24 w-full" />
    </div>
  </div>

  <div v-else-if="!article" class="shell py-16 text-center">
    <p class="eyebrow">Tin tức</p>
    <h1 class="page-title mt-2">{{ loadError || 'Không tìm thấy bài viết' }}</h1>
    <p class="lede mt-3 mx-auto">Bài có thể đã gỡ hoặc đường dẫn không còn đúng.</p>
    <button
      type="button"
      class="btn-primary mt-8 px-6 py-3 rounded-2xl text-[14px]"
      @click="router.push({ name: 'news' })"
    >
      Về danh sách tin
    </button>
  </div>

  <NewsArticleContent v-else :article="article" :related="related" />
</template>
