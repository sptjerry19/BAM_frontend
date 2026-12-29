<script setup>
import { ref, onMounted, onUnmounted, computed, watch } from 'vue'
import { motion, AnimatePresence } from 'motion-v'
import { getProducts, createProduct, updateProduct, deleteProduct } from '../../api'
import Modal from '../common/Modal.vue'
import FormField from '../common/FormField.vue'
import Stars from '../common/Stars.vue'
import Icon from '../common/Icon.vue'
import { categoryLabels, catIcons, formatCurrency, productCoverUrl, productImageUrl, productGallery } from '../../utils/labels'

const viewing = ref(null)
const viewIndex = ref(0)
const viewImages = computed(() => productGallery(viewing.value))
function openView(product) { viewing.value = product; viewIndex.value = 0 }
function editViewing() { const product = viewing.value; viewing.value = null; if (product) openEdit(product) }
function closeEditor() { if (saving.value) return; showModal.value = false; revokePreviews(); pendingFiles.value = [] }
function hideBroken(event) { event.target.style.visibility = 'hidden' }
function showLoaded(event) { event.target.style.visibility = 'visible' }
const products = ref([])
const loading = ref(true)
const saving = ref(false)
const showModal = ref(false)
const editing = ref(null)
const filterCategory = ref('')
const search = ref('')
const searchQuery = ref('')
const page = ref(1)
const perPage = 12
const formError = ref('')
const pagination = ref({
  current_page: 1,
  per_page: 12,
  total: 0,
  last_page: 1,
  has_more_pages: false,
})

const emptyForm = () => ({
  id: '',
  name: '',
  brand: '',
  category: 'racket',
  price: 0,
  original_price: null,
  stock: 0,
  rating: 4.5,
  reviews: 0,
  description: '',
  featured: false,
})

const form = ref(emptyForm())
/** Existing remote URLs kept when editing */
const existingImages = ref([])
/** Local File objects pending upload */
const pendingFiles = ref([])
/** Object URLs for pending file previews */
const pendingPreviews = ref([])

const categories = Object.entries(categoryLabels)
  .filter(([value]) => value !== 'other')
  .map(([value, label]) => ({ value, label }))
const categoryOptions = [{ value: '', label: 'Tất cả' }, ...categories]
const categoryFormOptions = categories

const previewItems = computed(() => [
  ...existingImages.value.map((url) => ({ type: 'remote', url: productImageUrl(url), key: url })),
  ...pendingPreviews.value.map((url, i) => ({ type: 'local', url, key: `local-${i}` })),
])

const pageNumbers = computed(() => {
  const last = pagination.value.last_page || 1
  const current = pagination.value.current_page || 1
  const windowSize = 5
  let start = Math.max(1, current - Math.floor(windowSize / 2))
  const end = Math.min(last, start + windowSize - 1)
  start = Math.max(1, end - windowSize + 1)
  const pages = []
  for (let i = start; i <= end; i++) pages.push(i)
  return pages
})

function discountPct(product) {
  if (!product.original_price || product.original_price <= product.price) return 0
  return Math.round((1 - product.price / product.original_price) * 100)
}

let searchTimer = null

async function load() {
  loading.value = true
  try {
    const category = filterCategory.value || undefined
    const res = await getProducts(category, {
      page: page.value,
      per_page: perPage,
      ...(searchQuery.value ? { search: searchQuery.value } : {}),
    })
    products.value = res.data
    if (res.pagination) {
      pagination.value = res.pagination
      page.value = res.pagination.current_page
    }
  } finally {
    loading.value = false
  }
}

function setCategory(value) {
  if (filterCategory.value === value) return
  filterCategory.value = value
  page.value = 1
  load()
}

function goToPage(p) {
  const last = pagination.value.last_page || 1
  const next = Math.min(Math.max(1, p), last)
  if (next === page.value) return
  page.value = next
  load()
}

watch(search, (value) => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    searchQuery.value = value.trim()
    page.value = 1
    load()
  }, 350)
})

onMounted(load)

onUnmounted(() => {
  clearTimeout(searchTimer)
  revokePreviews()
})

function revokePreviews() {
  pendingPreviews.value.forEach((url) => URL.revokeObjectURL(url))
  pendingPreviews.value = []
}

function openAdd() {
  editing.value = null
  form.value = emptyForm()
  form.value.id = `p${Date.now()}`
  existingImages.value = []
  pendingFiles.value = []
  revokePreviews()
  formError.value = ''
  showModal.value = true
}

function openEdit(product) {
  editing.value = product
  form.value = {
    id: product.id,
    name: product.name,
    brand: product.brand,
    category: product.category,
    price: product.price,
    original_price: product.original_price,
    stock: product.stock,
    rating: product.rating,
    reviews: product.reviews,
    description: product.description || '',
    featured: !!product.featured,
  }
  const imgs = Array.isArray(product.images) ? [...product.images] : []
  existingImages.value = imgs.length ? imgs : (product.image ? [product.image] : [])
  pendingFiles.value = []
  revokePreviews()
  formError.value = ''
  showModal.value = true
}

function onPickImages(e) {
  const files = [...(e.target.files || [])]
  e.target.value = ''
  if (!files.length) return

  const room = 12 - (existingImages.value.length + pendingFiles.value.length)
  const accepted = files.slice(0, Math.max(0, room))
  pendingFiles.value.push(...accepted)
  pendingPreviews.value.push(...accepted.map((f) => URL.createObjectURL(f)))
}

function removePreview(item, index) {
  if (item.type === 'remote') {
    existingImages.value = existingImages.value.filter((u) => u !== item.key)
    return
  }
  const localIndex = index - existingImages.value.length
  if (localIndex < 0) return
  URL.revokeObjectURL(pendingPreviews.value[localIndex])
  pendingFiles.value.splice(localIndex, 1)
  pendingPreviews.value.splice(localIndex, 1)
}

function buildFormData() {
  const fd = new FormData()
  const data = form.value
  if (!editing.value) fd.append('id', data.id)
  fd.append('name', data.name)
  fd.append('brand', data.brand)
  fd.append('category', data.category)
  fd.append('price', String(Number(data.price) || 0))
  if (data.original_price) fd.append('original_price', String(Number(data.original_price)))
  fd.append('stock', String(Number(data.stock) || 0))
  fd.append('rating', String(Number(data.rating) || 0))
  fd.append('reviews', String(Number(data.reviews) || 0))
  if (data.description) fd.append('description', data.description)
  fd.append('featured', data.featured ? '1' : '0')

  existingImages.value.forEach((url) => fd.append('keep_images[]', url))
  pendingFiles.value.forEach((file) => fd.append('image_files[]', file))

  return fd
}

async function save() {
  formError.value = ''
  if (!form.value.name?.trim() || !form.value.brand?.trim()) {
    formError.value = 'Vui lòng nhập tên và thương hiệu'
    return
  }
  if (!existingImages.value.length && !pendingFiles.value.length) {
    formError.value = 'Vui lòng thêm ít nhất 1 hình ảnh'
    return
  }

  saving.value = true
  try {
    const fd = buildFormData()
    if (editing.value) await updateProduct(editing.value.id, fd)
    else await createProduct(fd)
    showModal.value = false
    revokePreviews()
    await load()
  } catch (err) {
    formError.value = err?.api?.message || err?.response?.data?.message || 'Không thể lưu sản phẩm'
  } finally {
    saving.value = false
  }
}

async function remove(id) {
  if (confirm('Xóa sản phẩm này?')) {
    await deleteProduct(id)
    await load()
  }
}
</script>

<template>
  <div class="admin-page product-manager">
    <header class="admin-page__head admin-page__head--row">
      <div><p class="eyebrow">JBAM / Kho hàng</p><h1 class="page-title mt-2">Sản phẩm</h1><p class="lede mt-3">{{ pagination.total.toLocaleString('vi-VN') }} sản phẩm trong catalog</p></div>
      <button type="button" class="btn-primary product-add" @click="openAdd"><Icon name="plus" :size="18"/> Thêm sản phẩm</button>
    </header>
    <div class="product-toolbar">
      <label class="product-search"><Icon name="search" :size="19"/><input v-model="search" type="search" placeholder="Tìm theo tên, thương hiệu..." aria-label="Tìm sản phẩm"/></label>
      <span class="product-count">{{ products.length }} / {{ pagination.total.toLocaleString('vi-VN') }} sản phẩm</span>
    </div>
    <div class="product-filters" role="tablist" aria-label="Lọc danh mục">
      <button v-for="cat in categoryOptions" :key="cat.value" type="button" role="tab" class="admin-chip" :class="{ 'is-active': filterCategory === cat.value }" :aria-selected="filterCategory === cat.value" @click="setCategory(cat.value)">{{ cat.value ? cat.label : 'Tất cả' }}</button>
    </div>
    <div v-if="loading" class="product-grid"><div v-for="i in 12" :key="i" class="surface product-skeleton shimmer"/></div>
    <div v-else-if="!products.length" class="surface p-10 text-center"><p class="text-sm" style="color:var(--text-3)">Không tìm thấy sản phẩm phù hợp.</p></div>
    <div v-else class="product-grid">
      <motion.article v-for="(product,i) in products" :key="product.id" class="product-card" :initial="{opacity:0,y:12}" :animate="{opacity:1,y:0}" :transition="{delay:Math.min(i,8)*0.035,duration:0.26}">
        <button type="button" class="product-art" @click="openView(product)" :aria-label="'Xem '+product.name">
          <img v-if="productCoverUrl(product)" :src="productCoverUrl(product)" :alt="product.name" @error="hideBroken" @load="showLoaded"/>
          <span v-else class="product-placeholder">Chưa có ảnh</span>
          <span v-if="discountPct(product)>0" class="product-promo">-{{ discountPct(product) }}%</span>
          <span v-if="product.featured" class="product-feature">Nổi bật</span>
          <span class="product-image-count" v-if="(product.images||[]).length>1">{{ product.images.length }} ảnh</span>
          <span class="product-view-label">Xem chi tiết →</span>
        </button>
        <div class="product-card-body">
          <div class="product-meta">{{ product.brand }} · {{ categoryLabels[product.category] }}</div>
          <button type="button" class="product-name" @click="openView(product)" :title="product.name">{{ product.name }}</button>
          <div class="product-price"><strong>{{ formatCurrency(product.price) }}</strong><del v-if="discountPct(product)>0">{{ formatCurrency(product.original_price) }}</del></div>
          <div class="product-stock-row"><span class="product-stock" :class="{'out': product.stock<=0}"><i/>{{ product.stock>0 ? 'Kho: '+product.stock : 'Hết hàng' }}</span><Stars :rating="product.rating"/></div>
        </div>
        <div class="product-actions"><button type="button" class="btn-primary" @click="openView(product)">Xem →</button><button type="button" class="btn-ghost" @click="openEdit(product)">Chỉnh sửa</button><button type="button" class="product-delete" aria-label="Xóa sản phẩm" title="Xóa sản phẩm" @click="remove(product.id)"><Icon name="trash" :size="16"/></button></div>
      </motion.article>
    </div>
    <nav v-if="!loading && pagination.last_page>1" class="product-pagination" aria-label="Phân trang sản phẩm">
      <p class="mono text-[12.5px]" style="color:var(--text-3)">Trang {{ pagination.current_page }} / {{ pagination.last_page }}</p>
      <div class="flex flex-wrap items-center justify-center gap-1.5"><button type="button" class="btn-ghost rounded-xl px-3 py-2 text-[13px]" :disabled="pagination.current_page<=1 || loading" @click="goToPage(pagination.current_page-1)">Trước</button><button v-for="n in pageNumbers" :key="n" type="button" class="admin-chip" :class="{'is-active':n===pagination.current_page}" :disabled="loading" @click="goToPage(n)">{{n}}</button><button type="button" class="btn-ghost rounded-xl px-3 py-2 text-[13px]" :disabled="!pagination.has_more_pages || loading" @click="goToPage(pagination.current_page+1)">Sau</button></div>
    </nav>
    <AnimatePresence>
      <Modal v-if="viewing" title="Chi tiết sản phẩm" panel-width="1320px" @close="viewing=null">
        <div class="product-detail">
          <section class="product-editor-panel">
            <div class="detail-hero"><img v-if="viewImages[viewIndex]" :src="viewImages[viewIndex]" :alt="viewing.name" @error="hideBroken" @load="showLoaded"/><span v-else>Chưa có ảnh</span></div>
            <div class="detail-thumbs"><button v-for="(url,j) in viewImages" :key="j" type="button" :class="{selected:j===viewIndex}" @click="viewIndex=j" :aria-label="'Ảnh '+(j+1)"><img :src="url" alt="" @error="hideBroken" @load="showLoaded"/></button></div>
          </section>
          <section class="product-editor-panel detail-copy"><p class="product-meta">{{viewing.brand}} · {{categoryLabels[viewing.category]}}</p><h2>{{viewing.name}}</h2><div class="product-price"><strong>{{formatCurrency(viewing.price)}}</strong><del v-if="discountPct(viewing)>0">{{formatCurrency(viewing.original_price)}}</del></div><div class="product-stock-row"><span class="product-stock" :class="{out:viewing.stock<=0}"><i/>Kho: {{viewing.stock}}</span><Stars :rating="viewing.rating"/></div><p class="product-description">{{viewing.description || 'Chưa có mô tả.'}}</p><button type="button" class="btn-primary product-add" @click="editViewing">Chỉnh sửa sản phẩm →</button></section>
        </div>
      </Modal>
      <Modal v-else-if="showModal" :title="editing ? 'Chỉnh sửa sản phẩm' : 'Thêm sản phẩm'" panel-width="1440px" @close="closeEditor">
        <form @submit.prevent="save" class="product-editor">
          <section class="product-editor-panel product-media">
            <h3>01 · Hình ảnh sản phẩm</h3><p>Ảnh đầu tiên là ảnh bìa · {{previewItems.length}} / 12 ảnh</p>
            <div v-if="previewItems.length" class="detail-hero editor-hero"><img :src="previewItems[0].url" alt="Ảnh bìa" @error="hideBroken" @load="showLoaded"/></div>
            <div class="editor-gallery">
              <div v-for="(item,idx) in previewItems" :key="item.key" class="editor-thumb"><img :src="item.url" alt="" @error="hideBroken" @load="showLoaded"/><span v-if="idx===0" class="cover-label">Ảnh bìa</span><button type="button" class="remove-image" aria-label="Bỏ ảnh" @click="removePreview(item,idx)">×</button></div>
              <label v-if="previewItems.length<12" class="image-picker"><Icon name="plus" :size="26"/><span>Thêm ảnh</span><input type="file" accept="image/*" multiple class="hidden" @change="onPickImages"/></label>
            </div>
          </section>
          <div class="product-editor-fields">
            <section class="product-editor-panel"><h3>02 · Thông tin sản phẩm</h3><FormField v-model="form.name" label="Tên sản phẩm"/><div class="product-form-grid"><FormField v-model="form.brand" label="Thương hiệu"/><FormField v-model="form.category" label="Danh mục" type="select" :options="categoryFormOptions"/></div><FormField v-model="form.description" label="Mô tả" type="textarea"/></section>
            <section class="product-editor-panel"><h3>03 · Giá và kho hàng</h3><div class="product-form-grid"><FormField v-model="form.price" label="Giá bán (VND)" type="currency"/><FormField v-model="form.original_price" label="Giá gốc (VND)" type="currency"/><FormField v-model="form.stock" label="Tồn kho" type="number"/><FormField v-model="form.rating" label="Đánh giá" type="number" :min="0" :max="5" :step="0.1"/></div><label class="featured-checkbox"><input v-model="form.featured" type="checkbox"/> Sản phẩm nổi bật</label></section>
          </div>
          <p v-if="formError" class="product-error" role="alert">{{formError}}</p>
          <footer class="editor-footer"><button type="button" class="btn-ghost" :disabled="saving" @click="closeEditor">Hủy</button><button type="submit" class="btn-primary" :disabled="saving">{{saving?'Đang lưu...':'Lưu sản phẩm'}}</button></footer>
        </form>
      </Modal>
    </AnimatePresence>
  </div>
</template>
<style scoped>
.product-add{display:inline-flex;align-items:center;justify-content:center;gap:9px;min-height:48px;padding:12px 21px;border-radius:12px;font-weight:650;cursor:pointer;white-space:nowrap}
.product-toolbar{display:flex;gap:20px;align-items:center;margin-bottom:16px}.product-search{display:flex;align-items:center;gap:12px;flex:1;max-width:680px;background:var(--bg-2);border:1px solid var(--line);border-radius:12px;padding:0 16px;min-height:48px;color:var(--text-3)}.product-search input{width:100%;min-width:0;border:0;outline:none;background:transparent;color:var(--text);font-size:14px}.product-count{margin-left:auto;color:var(--text-3);font-size:13px;white-space:nowrap}.product-filters{display:flex;gap:8px;flex-wrap:wrap;padding-bottom:18px;margin-bottom:18px;border-bottom:1px solid var(--line)}
.product-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:18px}.product-card{display:flex;flex-direction:column;min-width:0;border:1px solid var(--line);border-radius:16px;overflow:hidden;background:var(--bg-2);transition:border-color .2s,box-shadow .2s}.product-card:hover{border-color:var(--text-3);box-shadow:0 10px 28px #0002}.product-art{display:block;position:relative;aspect-ratio:4/3;width:100%;background:#f3f3f1;overflow:hidden;cursor:pointer;border:0;color:#111}.product-art img{width:100%;height:100%;object-fit:contain;padding:16px;transition:transform .35s}.product-art:hover img{transform:scale(1.045)}.product-placeholder{display:grid;place-items:center;height:100%;color:#999}.product-promo,.product-feature,.product-image-count,.product-view-label{position:absolute;padding:6px 10px;font-size:11px;border-radius:8px;font-weight:650;background:#141414df;color:white}.product-promo{left:10px;top:10px;background:#b83d45}.product-feature{right:10px;top:10px}.product-image-count{left:10px;bottom:10px}.product-view-label{right:10px;bottom:10px}.product-card-body{display:grid;gap:10px;padding:16px;flex:1}.product-meta{color:var(--text-3);font-size:12px;text-transform:uppercase;letter-spacing:.05em}.product-name{font-weight:700;font-size:16px;line-height:1.4;min-height:44px;text-align:left;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;color:var(--text);cursor:pointer;background:none;border:0}.product-price{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}.product-price strong{font-size:19px;font-weight:800;color:var(--text)}.product-price del{font-size:12px;color:var(--text-3)}.product-stock-row{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}.product-stock{display:inline-flex;gap:7px;align-items:center;font-size:12px;color:#39ae84}.product-stock.out{color:#d96b75}.product-stock i{width:7px;height:7px;border-radius:100%;background:currentColor}.product-actions{display:grid;grid-template-columns:1fr 1fr 40px;gap:8px;border-top:1px solid var(--line);padding:12px}.product-actions button{min-height:40px;border-radius:9px;font-size:12px;font-weight:650;cursor:pointer;padding:7px 4px}.product-delete{background:#d96b7512;border:1px solid #d96b7533;color:#d96b75;display:grid;place-items:center}.product-skeleton{min-height:400px}.product-pagination{display:flex;justify-content:space-between;align-items:center;gap:16px;margin-top:24px}.product-pagination button:disabled{opacity:.4;cursor:not-allowed}
.product-detail,.product-editor{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:20px}.product-editor-panel{border:1px solid var(--line);border-radius:15px;background:var(--bg-1,var(--bg));padding:20px;min-width:0;display:grid;gap:16px;align-content:start}.product-editor-panel h3{font-size:16px;font-weight:750;color:var(--text)}.product-editor-panel p{font-size:13px;color:var(--text-3)}.detail-hero{position:relative;display:grid;place-items:center;aspect-ratio:4/3;border-radius:10px;background:#f3f3f1;overflow:hidden;color:#777}.detail-hero img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;padding:16px}.detail-thumbs,.editor-gallery{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.detail-thumbs button,.editor-thumb{aspect-ratio:1;position:relative;overflow:hidden;border:1px solid var(--line);border-radius:10px;background:#f3f3f1}.detail-thumbs button{cursor:pointer}.detail-thumbs button.selected{outline:2px solid var(--text)}.detail-thumbs img,.editor-thumb img{width:100%;height:100%;object-fit:contain;padding:5px}.detail-copy h2{font-size:27px;line-height:1.25;font-weight:800;color:var(--text)}.detail-copy .product-price strong{font-size:28px}.product-description{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.65;max-height:320px;overflow-y:auto}.product-editor-fields{display:grid;gap:16px;align-content:start}.product-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.editor-hero{aspect-ratio:16/10}.cover-label,.remove-image{position:absolute;top:5px;font-size:10px;border-radius:6px;padding:4px 6px;background:#171717dd;color:#fff}.cover-label{left:5px}.remove-image{right:5px;font-size:15px;line-height:1;cursor:pointer;background:#b83d45;padding:5px 8px}.image-picker{aspect-ratio:1;border:1px dashed var(--line);border-radius:10px;display:grid;align-content:center;justify-items:center;gap:7px;color:var(--text-2);font-size:12px;cursor:pointer}.featured-checkbox{display:flex;gap:10px;align-items:center;color:var(--text-2);cursor:pointer;font-size:14px}.editor-footer,.product-error{grid-column:1/-1}.editor-footer{display:flex;justify-content:flex-end;gap:12px}.editor-footer button{min-height:48px;padding:12px 25px;border-radius:11px;cursor:pointer;font-weight:650}.editor-footer button:disabled{opacity:.5;cursor:wait}.product-error{font-size:13px;color:#d96b75}
@media(max-width:1300px){.product-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:900px){.product-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.product-editor,.product-detail{grid-template-columns:1fr}.product-count{display:none}}@media(max-width:540px){.product-grid{grid-template-columns:1fr}.product-pagination{flex-direction:column}.product-editor-panel{padding:14px}.product-add{padding:10px 12px}.product-actions button{min-height:44px}.editor-gallery,.detail-thumbs{grid-template-columns:repeat(3,minmax(0,1fr))}.editor-footer button{flex:1}.product-name{min-height:auto}}
@media(prefers-reduced-motion:reduce){.product-card,.product-art img{transition:none}}
</style>
