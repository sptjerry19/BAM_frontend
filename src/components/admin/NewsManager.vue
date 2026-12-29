<script setup>
import { ref, computed, onMounted } from 'vue'
import { motion, AnimatePresence } from 'motion-v'
import {
  getNewsList,
  createNews,
  updateNews,
  deleteNews,
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  uploadFiles,
} from '../../api'
import Modal from '../common/Modal.vue'
import FormField from '../common/FormField.vue'
import HtmlEditor from '../common/HtmlEditor.vue'
import NewsArticleContent from '../user/NewsArticleContent.vue'
import { formatNewsDate, articleHtml } from '../../data/news'

const tab = ref('news')
const loading = ref(true)
const saving = ref(false)
const formError = ref('')

const previewNews = ref(null)
const previewCoverError = ref(false)
const previewHtml = computed(() => safePreviewHtml(articleHtml(previewNews.value)))
function openPreview(item) { previewCoverError.value = false; previewNews.value = item }
function editPreview() { const item = previewNews.value; previewNews.value = null; if (item) openEditNews(item) }
// Keep article formatting, not executable HTML or event handlers, in the admin preview.
function safePreviewHtml(html) {
  const t = document.createElement('template')
  t.innerHTML = html
  const allowed = new Set(['P','BR','DIV','SPAN','H1','H2','H3','H4','H5','H6','STRONG','B','EM','I','U','S','DEL','BLOCKQUOTE','UL','OL','LI','HR','PRE','CODE','FIGURE','FIGCAPTION','IMG','A','TABLE','THEAD','TBODY','TR','TH','TD'])
  const drop = new Set(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','FORM','INPUT','BUTTON','TEXTAREA','SELECT','LINK','META','SVG','MATH','TEMPLATE'])
  for (const el of [...t.content.querySelectorAll('*')]) {
    if (drop.has(el.tagName)) { el.remove(); continue }
    if (!allowed.has(el.tagName)) { el.replaceWith(...el.childNodes); continue }
    for (const attr of [...el.attributes]) {
      const name = attr.name.toLowerCase()
      const permit = (el.tagName === 'IMG' && ['src','alt','title'].includes(name)) || (el.tagName === 'A' && ['href','title'].includes(name)) || (['TD','TH'].includes(el.tagName) && ['colspan','rowspan'].includes(name))
      if (!permit) { el.removeAttribute(attr.name); continue }
      if (name === 'src' || name === 'href') {
        try { const url = new URL(attr.value, window.location.origin); if (!['http:','https:'].includes(url.protocol)) el.removeAttribute(attr.name) } catch { el.removeAttribute(attr.name) }
      }
    }
    if (el.tagName === 'A') { el.setAttribute('target','_blank'); el.setAttribute('rel','noopener noreferrer') }
  }
  return t.innerHTML
}
const articles = ref([])
const pagination = ref({ current_page: 1, last_page: 1, total: 0, has_more_pages: false })
const page = ref(1)
const categoryFilter = ref('')
const categories = ref([])
const uploading = ref(false)

const showNewsModal = ref(false)
const editingNews = ref(null)
const showCatModal = ref(false)
const editingCat = ref(null)

const emptyNews = () => ({
  title: '',
  category_id: '',
  tag: '',
  excerpt: '',
  date: new Date().toISOString().slice(0, 10),
  read: 3,
  featured: 0,
  cover_caption: '',
  image: '',
  content: '',
})

const emptyCat = () => ({
  name: '',
  image: '',
})

const newsForm = ref(emptyNews())
const draftPreview = ref(false)
const draftArticle = computed(() => ({
  ...editingNews.value,
  ...newsForm.value,
  title: newsForm.value.title || 'Chưa có tiêu đề',
  category: categories.value.find(c => String(c.id) === String(newsForm.value.category_id)),
}))
const draftRelated = computed(() => articles.value.filter(n => String(n.id) !== String(draftArticle.value.id) && (!draftArticle.value.category_id || String(n.category_id) === String(draftArticle.value.category_id))).slice(0, 3))
const draftPreviewHtml = computed(() => safePreviewHtml(articleHtml(newsForm.value)))
function toggleDraftPreview() {
  draftPreview.value = !draftPreview.value
}
const catForm = ref(emptyCat())

const categoryOptions = computed(() =>
  categories.value.map((c) => ({ value: String(c.id), label: c.name })),
)

const featuredOptions = [
  { value: 0, label: 'Thường' },
  { value: 1, label: 'Nổi bật' },
]

function toDateInput(value) {
  if (!value) return ''
  return String(value).slice(0, 10)
}

function apiError(err) {
  const errors = err?.api?.errors || err?.response?.data?.errors
  if (errors && typeof errors === 'object') {
    const first = Object.values(errors).flat()[0]
    if (first) return first
  }
  return err?.api?.message || err?.response?.data?.message || 'Không lưu được. Thử lại.'
}

async function loadCategories() {
  categories.value = await getCategories()
}

async function loadNews() {
  loading.value = true
  try {
    const params = { page: page.value, per_page: 12 }
    if (categoryFilter.value) params.category_id = categoryFilter.value
    const res = await getNewsList(params)
    articles.value = res.data
    if (res.pagination) {
      pagination.value = res.pagination
      page.value = res.pagination.current_page
    }
  } finally {
    loading.value = false
  }
}

function onFilterCategory() {
  page.value = 1
  loadNews()
}

async function load() {
  loading.value = true
  try {
    await loadCategories()
    await loadNews()
  } finally {
    loading.value = false
  }
}

onMounted(load)

function goToPage(p) {
  const last = pagination.value.last_page || 1
  const next = Math.min(Math.max(1, p), last)
  if (next === page.value) return
  page.value = next
  loadNews()
}

function openAddNews() {
  if (!categories.value.length) {
    tab.value = 'categories'
    alert('Hãy tạo danh mục trước khi thêm bài viết.')
    return
  }
  editingNews.value = null
  draftPreview.value = false
  newsForm.value = emptyNews()
  if (categoryOptions.value[0]) newsForm.value.category_id = categoryOptions.value[0].value
  formError.value = ''
  showNewsModal.value = true
}

function openEditNews(item) {
  draftPreview.value = false
  editingNews.value = item
  newsForm.value = {
    title: item.title || '',
    category_id: String(item.category_id || ''),
    tag: item.tag || '',
    excerpt: item.excerpt || '',
    date: toDateInput(item.date),
    read: item.read || 0,
    featured: item.featured ? 1 : 0,
    cover_caption: item.cover_caption || '',
    image: item.image || '',
    content: item.content || item.body || '',
  }
  formError.value = ''
  showNewsModal.value = true
}

async function saveNews() {
  saving.value = true
  formError.value = ''
  try {
    const payload = {
      ...newsForm.value,
      category_id: Number(newsForm.value.category_id),
      featured: Boolean(Number(newsForm.value.featured)),
      read: Number(newsForm.value.read) || 0,
    }
    if (editingNews.value) {
      await updateNews(editingNews.value.id, payload)
    } else {
      await createNews(payload)
    }
    showNewsModal.value = false
    await loadNews()
  } catch (err) {
    formError.value = apiError(err)
  } finally {
    saving.value = false
  }
}

async function removeNews(id) {
  if (!confirm('Xóa bài viết này?')) return
  await deleteNews(id)
  if (articles.value.length === 1 && page.value > 1) page.value -= 1
  await loadNews()
}

async function uploadImage(event, target) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  uploading.value = true
  formError.value = ''
  try {
    const res = await uploadFiles([file], target === 'category' ? 'categories' : 'news')
    const url = res?.urls?.[0]
    if (!url) throw new Error('upload')
    if (target === 'category') catForm.value.image = url
    else newsForm.value.image = url
  } catch (err) {
    formError.value = apiError(err)
  } finally {
    uploading.value = false
  }
}

function openAddCat() {
  editingCat.value = null
  catForm.value = emptyCat()
  formError.value = ''
  showCatModal.value = true
}

function openEditCat(cat) {
  editingCat.value = cat
  catForm.value = { name: cat.name || '', image: cat.image || '' }
  formError.value = ''
  showCatModal.value = true
}

async function saveCat() {
  saving.value = true
  formError.value = ''
  try {
    if (editingCat.value) {
      await updateCategory(editingCat.value.id, catForm.value)
    } else {
      await createCategory(catForm.value)
    }
    showCatModal.value = false
    await loadCategories()
  } catch (err) {
    formError.value = apiError(err)
  } finally {
    saving.value = false
  }
}

async function removeCat(id) {
  if (!confirm('Xóa danh mục này?')) return
  try {
    await deleteCategory(id)
    await loadCategories()
  } catch (err) {
    alert(apiError(err))
  }
}
</script>

<template>
  <div class="admin-page news-manager">
    <header class="admin-page__head admin-page__head--row">
      <div>
        <p class="eyebrow">Nội dung</p>
        <h1 class="page-title mt-2">Quản lý tin tức</h1>
        <p class="lede mt-3">
          {{ pagination.total || articles.length }} bài · {{ categories.length }} danh mục
        </p>
      </div>
      <button
        v-if="tab === 'news'"
        type="button"
        class="btn-primary rounded-xl px-5 py-3 text-[14px] font-semibold"
        @click="openAddNews"
      >
        Thêm bài
      </button>
      <button
        v-else
        type="button"
        class="btn-primary rounded-xl px-5 py-3 text-[14px] font-semibold"
        @click="openAddCat"
      >
        Thêm danh mục
      </button>
    </header>

    <div class="flex flex-wrap items-center gap-2 mb-6" role="tablist" aria-label="Quản lý tin">
      <button
        type="button"
        class="px-4 py-2 rounded-full text-[13px] font-semibold"
        :style="{
          background: tab === 'news' ? 'var(--text)' : 'transparent',
          color: tab === 'news' ? 'var(--bg)' : 'var(--text-2)',
          border: `1px solid ${tab === 'news' ? 'var(--text)' : 'var(--line)'}`,
        }"
        @click="tab = 'news'"
      >
        Bài viết
      </button>
      <button
        type="button"
        class="px-4 py-2 rounded-full text-[13px] font-semibold"
        :style="{
          background: tab === 'categories' ? 'var(--text)' : 'transparent',
          color: tab === 'categories' ? 'var(--bg)' : 'var(--text-2)',
          border: `1px solid ${tab === 'categories' ? 'var(--text)' : 'var(--line)'}`,
        }"
        @click="tab = 'categories'"
      >
        Danh mục
      </button>
      <select
        v-if="tab === 'news' && categories.length"
        v-model="categoryFilter"
        class="ml-auto input-field rounded-full px-3 py-2 text-[13px]"
        @change="onFilterCategory"
      >
        <option value="">Tất cả danh mục</option>
        <option v-for="c in categories" :key="c.id" :value="String(c.id)">{{ c.name }}</option>
      </select>
    </div>

    <!-- News -->
    <div v-show="tab === 'news'">
      <div class="md:hidden space-y-3">
        <div v-if="loading" class="surface p-8 text-center text-sm" style="color: var(--text-3)">Đang tải...</div>
        <div
          v-else-if="!articles.length"
          class="surface p-8 text-center text-sm"
          style="color: var(--text-3)"
        >
          Chưa có bài viết.
        </div>
        <motion.article
          v-for="(item, i) in articles"
          :key="item.id"
          class="surface p-4 news-interactive-row" @click="openPreview(item)"
          :initial="{ opacity: 0, y: 10 }"
          :animate="{ opacity: 1, y: 0 }"
          :transition="{ delay: i * 0.04 }"
        >
          <div class="flex items-start gap-3 mb-3">
            <button v-if="item.image" type="button" class="news-image-trigger" :aria-label="'Xem '+item.title" @click.stop="openPreview(item)"><img :src="item.image" alt="" class="news-cover-preview rounded-xl object-cover shrink-0" @error="$event.target.style.visibility='hidden'"/></button>
            <div class="min-w-0 flex-1">
              <button type="button" class="news-preview-trigger font-semibold text-[15px] leading-snug" @click.stop="openPreview(item)">{{ item.title }}</button>
              <div class="text-[12px] mt-1" style="color: var(--text-3)">
                {{ item.category?.name || item.tag }} · {{ formatNewsDate(item.date) }}
              </div>
            </div>
          </div>
          <div class="flex gap-2">
            <button type="button" class="btn-ghost px-3 py-2 rounded-xl font-semibold text-[12px]" @click.stop="openPreview(item)">Xem</button>
<button type="button" class="btn-ghost flex-1 text-[12px] py-2.5 rounded-xl font-semibold" @click.stop="openEditNews(item)">
              Sửa
            </button>
            <button
              type="button"
              class="flex-1 text-[12px] py-2.5 rounded-xl font-semibold"
              style="background: rgba(239,68,68,0.08); color: #ef4444; border: 1px solid rgba(239,68,68,0.2)"
              @click.stop="removeNews(item.id)"
            >
              Xóa
            </button>
          </div>
        </motion.article>
      </div>

      <div class="hidden md:block surface overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr style="color: var(--text-3); border-bottom: 1px solid var(--line)">
                <th class="text-left p-4 font-semibold text-[11px] uppercase tracking-[0.08em]">Bài viết</th>
                <th class="text-left p-4 font-semibold text-[11px] uppercase tracking-[0.08em]">Danh mục</th>
                <th class="text-left p-4 font-semibold text-[11px] uppercase tracking-[0.08em]">Ngày</th>
                <th class="text-left p-4 font-semibold text-[11px] uppercase tracking-[0.08em]">Nổi bật</th>
                <th class="text-right p-4 font-semibold text-[11px] uppercase tracking-[0.08em]">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="loading">
                <td colspan="5" class="p-8 text-center" style="color: var(--text-3)">Đang tải...</td>
              </tr>
              <tr v-else-if="!articles.length">
                <td colspan="5" class="p-8 text-center" style="color: var(--text-3)">Chưa có bài viết.</td>
              </tr>
              <tr
                v-for="item in articles"
                :key="item.id"
                class="admin-row news-interactive-row" @click="openPreview(item)"
                style="border-bottom: 1px solid var(--line)"
              >
                <td class="p-4">
                  <div class="flex items-center gap-3 min-w-0">
                    <button v-if="item.image" type="button" class="news-image-trigger" :aria-label="'Xem '+item.title" @click.stop="openPreview(item)"><img :src="item.image" alt="" class="news-list-cover rounded-xl object-cover shrink-0" @error="$event.target.style.visibility='hidden'"/></button>
                    <div class="min-w-0">
                      <button type="button" class="news-preview-trigger news-list-title font-semibold" @click.stop="openPreview(item)">{{ item.title }}</button>
                      <div class="news-list-excerpt mt-1" style="color: var(--text-3)">
                        {{ item.excerpt }}
                      </div>
                    </div>
                  </div>
                </td>
                <td class="p-4" style="color: var(--text-2)">{{ item.category?.name || item.tag }}</td>
                <td class="p-4 mono" style="color: var(--text-2)">{{ formatNewsDate(item.date) }}</td>
                <td class="p-4">{{ item.featured ? 'Có' : '—' }}</td>
                <td class="p-4 text-right">
                  <div class="flex items-center justify-end gap-2">
                    <button type="button" class="btn-ghost px-3 py-2 rounded-xl font-semibold text-[12px]" @click.stop="openPreview(item)">Xem</button>
<button type="button" class="btn-ghost text-[12px] py-2 px-3 rounded-xl font-semibold" @click.stop="openEditNews(item)">
                      Sửa
                    </button>
                    <button
                      type="button"
                      class="btn-ghost text-[12px] py-2 px-3 rounded-xl font-semibold"
                      style="color: #ef4444"
                      @click.stop="removeNews(item.id)"
                    >
                      Xóa
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div
        v-if="pagination.last_page > 1"
        class="flex items-center justify-center gap-3 mt-5"
      >
        <button
          type="button"
          class="btn-ghost rounded-xl px-4 py-2 text-[13px] font-semibold disabled:opacity-30"
          :disabled="pagination.current_page <= 1"
          @click="goToPage(pagination.current_page - 1)"
        >
          Trước
        </button>
        <span class="mono text-[12.5px]" style="color: var(--text-3)">
          Trang {{ pagination.current_page }} / {{ pagination.last_page }}
        </span>
        <button
          type="button"
          class="btn-ghost rounded-xl px-4 py-2 text-[13px] font-semibold disabled:opacity-30"
          :disabled="!pagination.has_more_pages"
          @click="goToPage(pagination.current_page + 1)"
        >
          Sau
        </button>
      </div>
    </div>

    <!-- Categories -->
    <div v-show="tab === 'categories'">
      <div class="md:hidden space-y-3">
        <div
          v-if="!categories.length"
          class="surface p-8 text-center text-sm"
          style="color: var(--text-3)"
        >
          Chưa có danh mục.
        </div>
        <motion.article
          v-for="(cat, i) in categories"
          :key="cat.id"
          class="surface p-4"
          :initial="{ opacity: 0, y: 10 }"
          :animate="{ opacity: 1, y: 0 }"
          :transition="{ delay: i * 0.04 }"
        >
          <div class="flex items-center gap-3 mb-3">
            <img
              v-if="cat.image"
              :src="cat.image"
              alt=""
              class="w-12 h-12 rounded-xl object-cover shrink-0"
            />
            <div class="font-semibold">{{ cat.name }}</div>
          </div>
          <div class="flex gap-2">
            <button type="button" class="btn-ghost flex-1 text-[12px] py-2.5 rounded-xl font-semibold" @click="openEditCat(cat)">
              Sửa
            </button>
            <button
              type="button"
              class="flex-1 text-[12px] py-2.5 rounded-xl font-semibold"
              style="background: rgba(239,68,68,0.08); color: #ef4444; border: 1px solid rgba(239,68,68,0.2)"
              @click="removeCat(cat.id)"
            >
              Xóa
            </button>
          </div>
        </motion.article>
      </div>

      <div class="hidden md:block surface overflow-hidden">
        <table class="w-full text-sm">
          <thead>
            <tr style="color: var(--text-3); border-bottom: 1px solid var(--line)">
              <th class="text-left p-4 font-semibold text-[11px] uppercase tracking-[0.08em]">Danh mục</th>
              <th class="text-right p-4 font-semibold text-[11px] uppercase tracking-[0.08em]">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="!categories.length">
              <td colspan="2" class="p-8 text-center" style="color: var(--text-3)">Chưa có danh mục.</td>
            </tr>
            <tr
              v-for="cat in categories"
              :key="cat.id"
              class="admin-row"
              style="border-bottom: 1px solid var(--line)"
            >
              <td class="p-4">
                <div class="flex items-center gap-3">
                  <img
                    v-if="cat.image"
                    :src="cat.image"
                    alt=""
                    class="category-list-cover rounded-xl object-cover"
                  />
                  <div class="font-semibold">{{ cat.name }}</div>
                </div>
              </td>
              <td class="p-4 text-right">
                <div class="flex items-center justify-end gap-2">
                  <button type="button" class="btn-ghost text-[12px] py-2 px-3 rounded-xl font-semibold" @click="openEditCat(cat)">
                    Sửa
                  </button>
                  <button
                    type="button"
                    class="btn-ghost text-[12px] py-2 px-3 rounded-xl font-semibold"
                    style="color: #ef4444"
                    @click="removeCat(cat.id)"
                  >
                    Xóa
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <AnimatePresence>
      <Modal v-if="previewNews" title="Xem trước bài viết" panel-width="1280px" @close="previewNews=null">
        <article class="news-preview">
          <div class="preview-meta"><span>{{ previewNews.category?.name || previewNews.tag || 'Tin tức' }}</span><span>{{ formatNewsDate(previewNews.date) }}</span><span v-if="previewNews.read">{{ previewNews.read }} phút đọc</span><span v-if="previewNews.featured" class="admin-badge">Nổi bật</span></div>
          <h1>{{ previewNews.title }}</h1>
          <p v-if="previewNews.excerpt" class="preview-excerpt">{{ previewNews.excerpt }}</p>
          <figure class="preview-cover"><img v-if="previewNews.image && !previewCoverError" :src="previewNews.image" :alt="previewNews.title" @error="previewCoverError=true"/><div v-else class="preview-empty-cover">Ảnh bìa chưa hiển thị</div><figcaption v-if="previewNews.cover_caption">{{ previewNews.cover_caption }}</figcaption></figure>
          <div v-if="previewHtml" class="news-prose preview-body" v-html="previewHtml"></div>
          <p v-else class="preview-empty-cover">Chưa có nội dung bài viết.</p>
          <div class="preview-actions"><button type="button" class="btn-ghost" @click="previewNews=null">Đóng</button><button type="button" class="btn-primary" @click="editPreview">Chỉnh sửa bài viết →</button></div>
        </article>
      </Modal>
    </AnimatePresence>
    <AnimatePresence>
      <Modal v-if="showNewsModal" wide panel-width="1440px" :title="editingNews ? 'Sửa bài viết' : 'Thêm bài viết'" @close="showNewsModal = false">
        <div class="news-editor space-y-4">
          <p v-if="formError" class="text-[13px]" style="color: #ef4444">{{ formError }}</p>
          <FormField v-model="newsForm.title" label="Tiêu đề" />
          <FormField v-model="newsForm.category_id" label="Danh mục" type="select" :options="categoryOptions" />
          <div class="grid grid-cols-2 gap-4">
            <FormField v-model="newsForm.tag" label="Thẻ" />
            <FormField v-model="newsForm.featured" label="Nổi bật" type="select" :options="featuredOptions" />
          </div>
          <FormField v-model="newsForm.excerpt" label="Tóm tắt" type="textarea" />
          <div class="grid grid-cols-2 gap-4">
            <FormField v-model="newsForm.date" label="Ngày đăng" type="date" />
            <FormField v-model="newsForm.read" label="Phút đọc" type="number" :min="0" />
          </div>
          <div class="space-y-1.5">
            <label class="block uppercase tracking-wider font-semibold" style="font-size: 11px; color: #64748b">
              Ảnh bìa
            </label>
            <div class="news-editor-cover news-article-cover">
              <img
                v-if="newsForm.image"
                :src="newsForm.image"
                alt=""
                class="news-article-cover-image"
              />
              <div v-else class="news-article-cover-empty">Chưa có ảnh bìa</div>
              <div class="news-article-cover-actions">
                <label class="btn-ghost inline-flex items-center rounded-xl px-3 py-2 text-[12px] font-semibold cursor-pointer">
                  {{ uploading ? 'Đang tải...' : 'Tải ảnh lên' }}
                  <input type="file" accept="image/*" class="hidden" :disabled="uploading" @change="uploadImage($event, 'news')" />
                </label>
              </div>
            </div>
          </div>
          <FormField v-model="newsForm.cover_caption" label="Chú thích ảnh" />
          <div class="space-y-1.5">
            <div class="news-content-header">
              <label class="block uppercase tracking-wider font-semibold" style="font-size: 11px; color: #64748b">
              Nội dung
            </label>
              <button type="button" class="btn-ghost news-draft-toggle" :aria-pressed="draftPreview" @click="toggleDraftPreview">{{ draftPreview ? 'Quay lại chỉnh sửa' : 'Xem trước' }}</button>
            </div>
            <div v-show="!draftPreview"><HtmlEditor v-model="newsForm.content" placeholder="Viết nội dung bài viết..." /></div>
            <div v-if="draftPreview" class="news-public-preview">
              <div class="draft-preview-badge">Bản xem trước · Chưa lưu</div>
              <NewsArticleContent :article="draftArticle" :related="draftRelated" :html-override="draftPreviewHtml" preview />
              <div class="preview-actions"><button type="button" class="btn-ghost" @click="toggleDraftPreview">Quay lại chỉnh sửa</button></div>
            </div>
          </div>
          <div class="flex gap-3 pt-2">
            <button
              type="button"
              class="btn-primary flex-1 rounded-xl py-3 text-[14px] font-semibold disabled:opacity-40"
              :disabled="saving || uploading"
              @click="saveNews"
            >
              {{ saving ? 'Đang lưu...' : 'Lưu' }}
            </button>
            <button type="button" class="btn-ghost flex-1 rounded-xl py-3 text-[14px] font-semibold" @click="showNewsModal = false">
              Hủy
            </button>
          </div>
        </div>
      </Modal>
    </AnimatePresence>

    <AnimatePresence>
      <Modal v-if="showCatModal" panel-width="900px" :title="editingCat ? 'Sửa danh mục' : 'Thêm danh mục'" @close="showCatModal = false">
        <div class="news-editor space-y-4">
          <p v-if="formError" class="text-[13px]" style="color: #ef4444">{{ formError }}</p>
          <FormField v-model="catForm.name" label="Tên danh mục" />
          <div class="space-y-1.5">
            <label class="block uppercase tracking-wider font-semibold" style="font-size: 11px; color: #64748b">
              Ảnh danh mục
            </label>
            <div class="news-editor-cover flex items-start gap-3">
              <img
                v-if="catForm.image"
                :src="catForm.image"
                alt=""
                class="news-cover-preview rounded-xl object-cover shrink-0"
              />
              <div class="flex-1 space-y-2 min-w-0">
                <FormField v-model="catForm.image" placeholder="URL ảnh hoặc tải lên" />
                <label class="btn-ghost inline-flex items-center rounded-xl px-3 py-2 text-[12px] font-semibold cursor-pointer">
                  {{ uploading ? 'Đang tải...' : 'Tải ảnh lên' }}
                  <input type="file" accept="image/*" class="hidden" :disabled="uploading" @change="uploadImage($event, 'category')" />
                </label>
              </div>
            </div>
          </div>
          <div class="flex gap-3 pt-2">
            <button
              type="button"
              class="btn-primary flex-1 rounded-xl py-3 text-[14px] font-semibold disabled:opacity-40"
              :disabled="saving || uploading"
              @click="saveCat"
            >
              {{ saving ? 'Đang lưu...' : 'Lưu' }}
            </button>
            <button type="button" class="btn-ghost flex-1 rounded-xl py-3 text-[14px] font-semibold" @click="showCatModal = false">
              Hủy
            </button>
          </div>
        </div>
      </Modal>
    </AnimatePresence>
  </div>
</template>
<style scoped>
.news-list-cover{width:124px;height:84px}.category-list-cover{width:84px;height:64px}.news-list-title{font-size:16px;line-height:1.4;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.news-list-excerpt{max-width:650px;font-size:13px;line-height:1.5;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.news-manager table td,.news-manager table th{padding:20px 18px}.news-manager table td{font-size:14px}.news-manager table th{font-size:12px}.news-manager button{cursor:pointer}.news-manager table button{min-height:40px}.news-cover-preview{height:108px;width:152px}.news-editor{padding:4px}.news-editor-cover{background:var(--bg-2);border:1px solid var(--line);border-radius:12px;padding:14px}.news-editor-cover .news-cover-preview{width:240px;max-width:44%;height:156px}.news-editor :deep(textarea){min-height:110px}.news-editor :deep(.ProseMirror){min-height:300px}.news-editor button{min-height:42px}@media(max-width:640px){.news-cover-preview{width:100px;height:80px}.news-editor-cover .news-cover-preview{width:100px;height:80px}.news-editor-cover{padding:10px}.news-editor :deep(.ProseMirror){min-height:200px}}
.news-preview{max-width:1010px;margin:0 auto;display:grid;gap:19px}.preview-meta{display:flex;align-items:center;flex-wrap:wrap;gap:12px;color:var(--text-3);font-size:13px}.preview-meta>span:first-child{font-weight:700;text-transform:uppercase;color:var(--text);letter-spacing:.08em}.news-preview h1{font-size:clamp(25px,3vw,44px);font-weight:800;line-height:1.14;color:var(--text);letter-spacing:-.03em;margin:0}.preview-excerpt{font-size:17px;line-height:1.65;color:var(--text-2)}.preview-cover{margin:0}.preview-cover>img{width:100%;max-height:450px;object-fit:contain;background:var(--bg-2);border-radius:14px}.preview-cover figcaption{font-size:12px;color:var(--text-3);margin-top:8px}.preview-empty-cover{padding:28px;text-align:center;border:1px dashed var(--line);background:var(--bg-2);border-radius:12px;color:var(--text-3);font-size:13px}.preview-body{max-width:78ch;margin:6px auto;font-size:16px;line-height:1.8;overflow-wrap:anywhere;min-width:0}.preview-body :deep(img){max-width:100%;height:auto;border-radius:10px}.preview-body :deep(table){display:block;overflow-x:auto;width:100%;border-collapse:collapse}.preview-actions{display:flex;justify-content:flex-end;gap:10px;border-top:1px solid var(--line);padding-top:18px}.preview-actions button{min-height:44px;padding:11px 22px;border-radius:10px;cursor:pointer;font-weight:650}.news-preview-trigger{cursor:pointer;border:0;padding:0;text-align:left;background:none;color:var(--text);max-width:100%}.news-preview-trigger:hover{text-decoration:underline;text-underline-offset:4px}.news-image-trigger{border:0;padding:0;background:var(--bg-2);border-radius:10px;flex-shrink:0;overflow:hidden;cursor:pointer}.news-image-trigger img{display:block}.news-preview-trigger:focus-visible,.news-image-trigger:focus-visible{outline:2px solid var(--text);outline-offset:3px}
.preview-body :deep(p){margin:0 0 15px}.preview-body :deep(h2){font-weight:800;font-size:23px;margin:22px 0 9px;line-height:1.3}.preview-body :deep(h3){font-weight:700;font-size:19px;margin:18px 0 8px}.preview-body :deep(ul){list-style:disc;padding-left:24px;margin:12px 0}.preview-body :deep(ol){list-style:decimal;padding-left:24px;margin:12px 0}.preview-body :deep(blockquote){border-left:3px solid var(--line);padding-left:16px;margin:14px 0;color:var(--text-2)}
.news-interactive-row{cursor:pointer;transition:background-color .18s,border-color .18s}.news-interactive-row:hover{background:var(--bg-3)}.news-interactive-row:hover .news-preview-trigger{text-decoration:underline;text-underline-offset:4px}.news-interactive-row:focus-within{background:var(--bg-3)}
.news-article-cover{display:grid;gap:12px}.news-article-cover-image{display:block;width:100%;height:auto;max-height:520px;object-fit:contain;border-radius:10px;background:var(--bg-3)}.news-article-cover-empty{display:grid;place-items:center;min-height:180px;color:var(--text-3);border:1px dashed var(--line);border-radius:10px}.news-article-cover-actions{display:flex;justify-content:flex-end}.news-article-cover-actions label{min-height:42px;padding:10px 18px}@media(max-width:640px){.news-article-cover-image{max-height:300px}.news-article-cover-actions label{width:100%;justify-content:center}}
.news-content-header{display:flex;justify-content:space-between;align-items:center;gap:12px}.news-draft-toggle{cursor:pointer;min-height:42px;padding:9px 18px;border-radius:10px;font-weight:650}.news-draft-preview{padding:clamp(16px,3vw,36px);border:1px solid var(--line);border-radius:14px;max-width:none;background:var(--bg-2);margin-top:8px}.draft-preview-badge{font-size:12px;letter-spacing:.06em;font-weight:650;color:var(--text-3);text-transform:uppercase}.news-draft-preview .preview-body{width:100%}
.news-public-preview{border:1px solid var(--line);border-radius:14px;overflow:hidden;background:var(--bg);margin-top:8px}.news-public-preview>.draft-preview-badge{padding:14px 18px}.news-public-preview>.preview-actions{margin:0 18px 18px}</style>