<script setup>
import { ref, inject, onMounted, onUnmounted, computed, watch, nextTick } from 'vue'
import { motion, AnimatePresence } from 'motion-v'
import {
  getProducts,
  getProductsByIds,
  getCustomEquipments,
  createCustomEquipment,
  deleteCustomEquipment,
} from '../../api'
import Stars from '../common/Stars.vue'
import FormField from '../common/FormField.vue'
import Icon from '../common/Icon.vue'
import { categoryLabels, formatCurrency, catIcons, productImageUrl, productCoverUrl } from '../../utils/labels'

const emit = defineEmits(['go-shop'])

const user = inject('user')
const goToShop = inject('goToShop', null)
const addToEquipment = inject('addToEquipment', null)
const removeFromEquipment = inject('removeFromEquipment', null)
const openProductDetail = inject('openProductDetail', null)

const tab = ref('store')
const products = ref([])
const customItems = ref([])
const showForm = ref(false)
const showPicker = ref(false)
const pickerSearch = ref('')
const pickerCategory = ref('')
const pickerQuery = ref('')
const pickerPage = ref(1)
const pickerLoading = ref(false)
const pickerProducts = ref([])
const pickerImageErrors = ref(new Set())
const pickerHasMore = ref(true)
const pickerError = ref(false)
const pickerScroll = ref(null)
const submitting = ref(false)
const formError = ref('')
const attachingId = ref(null)

const form = ref({
  name: '',
  brand: '',
  category: 'racket',
  price: '',
  notes: '',
  image: '',
})

const categoryOptions = Object.entries(categoryLabels).map(([value, label]) => ({ value, label }))

const myEquipment = computed(() => products.value)

const catGroups = computed(() => {
  const groups = {}
  myEquipment.value.forEach((p) => {
    if (!groups[p.category]) groups[p.category] = []
    groups[p.category].push(p)
  })
  return groups
})

const storeCount = computed(() => myEquipment.value.length)
const customCount = computed(() => customItems.value.length)

const ownedIds = computed(() => new Set((user.value?.equipment || []).map(String)))

const availableProducts = computed(() =>
  pickerProducts.value.filter((p) => !ownedIds.value.has(String(p.id))),
)

const virtualTop = ref(0)
const virtualViewport = ref(800)
const virtualWidth = ref(900)
const virtualColumns = ref(4)
const virtualGap = ref(12)
const virtualCardHeight = computed(() => {
  const cellWidth = (virtualWidth.value - (virtualColumns.value - 1) * virtualGap.value) / virtualColumns.value
  return Math.ceil(Math.max(100, cellWidth) / (virtualColumns.value === 2 ? 1 : 1.15) + (virtualColumns.value === 2 ? 88 : 98))
})
const virtualStride = computed(() => virtualCardHeight.value + virtualGap.value)
const virtualRows = computed(() => Math.ceil(availableProducts.value.length / virtualColumns.value))
const virtualStart = computed(() => Math.min(Math.max(0, virtualRows.value - 1), Math.max(0, Math.floor(virtualTop.value / virtualStride.value) - 2)))
const virtualEnd = computed(() => Math.min(virtualRows.value, Math.max(virtualStart.value + 1, Math.ceil((virtualTop.value + virtualViewport.value) / virtualStride.value) + 2)))
const visibleProducts = computed(() => availableProducts.value.slice(virtualStart.value * virtualColumns.value, virtualEnd.value * virtualColumns.value))
const virtualGridStyle = computed(() => ({
  '--equipment-columns': virtualColumns.value,
  '--equipment-gap': virtualGap.value + 'px',
  '--equipment-card-height': virtualCardHeight.value + 'px',
  paddingTop: virtualStart.value * virtualStride.value + 'px',
  paddingBottom: (virtualRows.value - virtualEnd.value) * virtualStride.value + 'px',
}))
let pickerResizeObserver = null
function measurePicker() {
  const el = pickerScroll.value
  if (!el) return
  const style = getComputedStyle(el)
  virtualWidth.value = Math.max(1, el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight))
  virtualViewport.value = el.clientHeight || 800
  virtualColumns.value = window.innerWidth <= 640 ? 2 : window.innerWidth <= 1000 ? 3 : 4
  virtualGap.value = virtualColumns.value === 2 ? 10 : 12
  virtualTop.value = el.scrollTop
}
watch(pickerScroll, (el) => {
  pickerResizeObserver?.disconnect()
  pickerResizeObserver = null
  if (!el) return
  measurePicker()
  if (typeof ResizeObserver !== 'undefined') {
    pickerResizeObserver = new ResizeObserver(measurePicker)
    pickerResizeObserver.observe(el)
  }
}, { flush: 'post' })
function onPickerScroll() {
  virtualTop.value = pickerScroll.value?.scrollTop || 0
  maybeLoadMore()
}

async function loadOwnedProducts() {
  const ids = user.value?.equipment || []
  products.value = await getProductsByIds(ids)
}

async function loadCustom() {
  if (!user.value?.id) return
  try {
    const data = await getCustomEquipments(user.value.id)
    customItems.value = Array.isArray(data) ? data : data?.data || []
  } catch {
    customItems.value = []
  }
}

let pickerTimer = null
let previousOverflow = null
function unlockEquipmentScroll() {
  if (!previousOverflow) return
  document.documentElement.style.overflow = previousOverflow.root
  document.body.style.overflow = previousOverflow.body
  previousOverflow = null
}
watch(() => showPicker.value || showForm.value, (open) => {
  if (!open) { unlockEquipmentScroll(); return }
  if (previousOverflow) return
  previousOverflow = { root: document.documentElement.style.overflow, body: document.body.style.overflow }
  document.documentElement.style.overflow = 'hidden'
  document.body.style.overflow = 'hidden'
}, { flush: 'sync' })

let pickerRequest = 0

function maybeLoadMore() {
  const el = pickerScroll.value
  if (!el || !showPicker.value || pickerLoading.value || !pickerHasMore.value || pickerError.value) return
  if (el.scrollHeight - el.scrollTop - el.clientHeight < 240) loadPicker()
}

async function loadPicker(reset = false) {
  if (!reset && (pickerLoading.value || !pickerHasMore.value || !showPicker.value)) return
  const request = ++pickerRequest
  if (reset) {
    pickerPage.value = 1
    pickerProducts.value = []
    pickerImageErrors.value.clear()
    pickerHasMore.value = true
    virtualTop.value = 0
    if (pickerScroll.value) pickerScroll.value.scrollTop = 0
  }
  const page = pickerPage.value
  pickerLoading.value = true
  pickerError.value = false
  try {
    const res = await getProducts(pickerCategory.value || undefined, {
      page,
      per_page: 12,
      ...(pickerQuery.value ? { search: pickerQuery.value } : {}),
    })
    if (request !== pickerRequest || !showPicker.value) return
    const seen = new Set(pickerProducts.value.map(p => String(p.id)))
    const incoming = Array.isArray(res.data) ? res.data : []
    const fresh = incoming.filter(p => {
      const id = String(p.id)
      if (seen.has(id)) return false
      seen.add(id)
      return true
    })
    pickerProducts.value = [...pickerProducts.value, ...fresh]
    pickerHasMore.value = incoming.length > 0 && (res.pagination
      ? Boolean(res.pagination.has_more_pages ?? (page < res.pagination.last_page))
      : incoming.length === 12 && fresh.length > 0)
    pickerPage.value = page + 1
  } catch {
    if (request === pickerRequest) pickerError.value = true
  } finally {
    if (request === pickerRequest) {
      pickerLoading.value = false
      await nextTick()
      measurePicker()
      maybeLoadMore()
    }
  }
}

function changePickerCategory(category) {
  if (pickerCategory.value === category) return
  clearTimeout(pickerTimer)
  pickerCategory.value = category
  pickerQuery.value = pickerSearch.value.trim()
  loadPicker(true)
}

watch(showPicker, (open) => {
  clearTimeout(pickerTimer)
  if (!open) {
    pickerRequest++
    pickerLoading.value = false
    return
  }
  pickerSearch.value = ''
  pickerCategory.value = ''
  pickerQuery.value = ''
  loadPicker(true)
})

watch(pickerSearch, (value) => {
  clearTimeout(pickerTimer)
  const query = value.trim()
  if (query === pickerQuery.value) return
  pickerTimer = setTimeout(() => {
    if (!showPicker.value || query === pickerQuery.value) return
    pickerQuery.value = query
    loadPicker(true)
  }, 350)
})

function navigateShop() {
  if (goToShop) goToShop()
  else emit('go-shop')
}

function openForm() {
  form.value = { name: '', brand: '', category: 'racket', price: '', notes: '', image: '' }
  formError.value = ''
  showForm.value = true
}

function onImagePick(e) {
  const file = e.target.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    form.value.image = reader.result
  }
  reader.readAsDataURL(file)
}

async function submitCustom() {
  if (!form.value.name.trim()) {
    formError.value = 'Vui lòng nhập tên trang bị'
    return
  }
  formError.value = ''
  submitting.value = true
  try {
    const payload = {
      name: form.value.name.trim(),
      brand: form.value.brand.trim() || null,
      category: form.value.category,
      price: form.value.price ? Number(form.value.price) : null,
      notes: form.value.notes.trim() || null,
      image: form.value.image || null,
    }
    const created = await createCustomEquipment(user.value?.id || 'm1', payload)
    customItems.value.unshift(created?.id ? created : created?.data || created)
    showForm.value = false
  } catch {
    formError.value = 'Không thể lưu trang bị. Vui lòng thử lại.'
  } finally {
    submitting.value = false
  }
}

async function removeCustom(id) {
  try {
    await deleteCustomEquipment(id)
    customItems.value = customItems.value.filter((x) => x.id !== id)
  } catch {
    /* ignore */
  }
}

async function pickProduct(p) {
  if (!addToEquipment || attachingId.value) return
  attachingId.value = p.id
  try {
    await addToEquipment(p.id)
    await loadOwnedProducts()
  } finally {
    attachingId.value = null
  }
}

async function detachProduct(id) {
  if (removeFromEquipment) await removeFromEquipment(id)
  await loadOwnedProducts()
}

function viewProduct(p) {
  if (openProductDetail) openProductDetail(p)
}

onMounted(async () => {
  await Promise.all([loadOwnedProducts(), loadCustom()])
})

onUnmounted(() => {
  pickerRequest++
  pickerResizeObserver?.disconnect()
  unlockEquipmentScroll()
  clearTimeout(pickerTimer)
})
</script>

<template>
  <div class="space-y-6">
    <header>
      <h1 class="page-title">Trang bị của tôi</h1>
      <p class="lede mt-3">
        Lưu lại vợt, giày và phụ kiện đang dùng để theo dõi chi phí và biết khi nào cần thay.
      </p>
    </header>

    <div class="flex gap-1 p-1 rounded-xl w-full sm:w-fit overflow-x-auto no-scrollbar" style="background: rgba(255,255,255,0.04)">
      <button
        v-for="t in [
          { id: 'store', label: 'Từ cửa hàng', count: storeCount },
          { id: 'custom', label: 'Tùy chỉnh', count: customCount },
        ]"
        :key="t.id"
        type="button"
        class="relative flex-1 sm:flex-none px-4 py-2.5 rounded-lg text-xs font-semibold whitespace-nowrap min-h-[44px]"
        :style="{ color: tab === t.id ? 'var(--text)' : 'var(--text-2)' }"
        @click="tab = t.id"
      >
        <motion.div
          v-if="tab === t.id"
          layout-id="equip-tab"
          class="absolute inset-0 rounded-lg"
          style="background: var(--accent-soft); border: 1px solid var(--line)"
          :transition="{ type: 'spring', stiffness: 400, damping: 30 }"
        />
        <span class="relative">{{ t.label }}</span>
        <span class="relative ml-1 mono text-[10px]" style="color: #475569">({{ t.count }})</span>
      </button>
    </div>

    <AnimatePresence mode="wait">
      <motion.div
        v-if="tab === 'store'"
        key="store"
        :initial="{ opacity: 0, y: 8 }"
        :animate="{ opacity: 1, y: 0 }"
        :exit="{ opacity: 0, y: -8 }"
        class="space-y-5"
      >
        <div class="flex flex-col sm:flex-row gap-2">
          <motion.button
            type="button"
            class="btn-primary flex-1 px-4 py-3 rounded-xl text-sm font-semibold min-h-[48px]"
            :whileTap="{ scale: 0.98 }"
            @click="showPicker = true"
          >
            + Chọn từ cửa hàng
          </motion.button>
          <motion.button
            type="button"
            class="btn-ghost flex-1 px-4 py-3 rounded-xl text-sm font-semibold min-h-[48px]"
            :whileTap="{ scale: 0.98 }"
            @click="navigateShop"
          >
            Mở cửa hàng
          </motion.button>
        </div>

        <template v-if="storeCount > 0">
          <motion.div
            v-for="(items, cat, gi) in catGroups"
            :key="cat"
            :initial="{ opacity: 0, y: 15 }"
            :animate="{ opacity: 1, y: 0 }"
            :transition="{ delay: gi * 0.08 }"
          >
            <div class="flex items-center gap-2 mb-3">
              <div class="w-1 h-5 rounded-full" style="background: #84cc16" />
              <h2 class="font-heading font-bold text-base">{{ categoryLabels[cat] }}</h2>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <motion.div
                v-for="(p, i) in items"
                :key="p.id"
                class="rounded-2xl p-4 relative overflow-hidden cursor-pointer"
                style="background: var(--bg-1); border: 1px solid var(--line)"
                :initial="{ opacity: 0, scale: 0.92 }"
                :animate="{ opacity: 1, scale: 1 }"
                :transition="{ delay: gi * 0.08 + i * 0.05 }"
                :whileTap="{ scale: 0.98 }"
                @click="viewProduct(p)"
              >
                <div class="equipment-photo equipment-owned-photo">
                  <img v-if="productCoverUrl(p)" :src="productCoverUrl(p)" :alt="p.name" loading="lazy" />
                  <span v-else class="equipment-placeholder">{{ catIcons[cat] || '?' }}</span>
                </div>
                <div class="equipment-info">
                  <div class="equipment-brand">{{ p.brand }}</div>
                  <div class="equipment-name">{{ p.name }}</div>
                  <div v-if="Number(p.price)>0" class="equipment-price">{{ formatCurrency(p.price) }}</div>
                </div>
                <div class="flex items-center justify-between gap-2">
                  <Stars :rating="p.rating" :size="12" />
                  <motion.button
                    type="button"
                    class="text-xs px-3 py-1.5 rounded-lg min-h-[36px]"
                    style="background: rgba(239,68,68,0.12); color: #ef4444; border: 1px solid rgba(239,68,68,0.25)"
                    :whileTap="{ scale: 0.95 }"
                    @click.stop="detachProduct(p.id)"
                  >
                    Gỡ
                  </motion.button>
                </div>
              </motion.div>
            </div>
          </motion.div>
        </template>

        <motion.div
          v-else
          class="surface-quiet px-6 py-14 text-center"
          :initial="{ opacity: 0 }"
          :animate="{ opacity: 1 }"
        >
          <span
            class="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center"
            style="background: var(--accent-soft); color: var(--accent)"
          >
            <Icon name="racket" :size="23" />
          </span>
          <p class="font-heading font-bold text-[16px] mt-4">Chưa có trang bị nào từ cửa hàng</p>
          <p class="text-[13px] mt-1.5" style="color: var(--text-3)">
            Chọn sản phẩm bạn đang dùng để lưu vào danh sách này.
          </p>
        </motion.div>
      </motion.div>

      <motion.div
        v-else
        key="custom"
        :initial="{ opacity: 0, y: 8 }"
        :animate="{ opacity: 1, y: 0 }"
        :exit="{ opacity: 0, y: -8 }"
        class="space-y-5"
      >
        <motion.button
          type="button"
          class="btn-primary w-full sm:w-auto px-4 py-3 rounded-xl text-sm font-semibold min-h-[48px]"
          :whileTap="{ scale: 0.97 }"
          @click="openForm"
        >
          + Thêm trang bị tùy chỉnh
        </motion.button>

        <div v-if="customCount === 0" class="surface-quiet px-6 py-14 text-center">
          <span
            class="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center"
            style="background: var(--accent-soft); color: var(--accent)"
          >
            <Icon name="bag" :size="23" />
          </span>
          <p class="font-heading font-bold text-[16px] mt-4">Chưa có trang bị tùy chỉnh</p>
          <p class="text-[13px] mt-1.5" style="color: var(--text-3)">
            Tải ảnh và nhập thông tin món đồ bạn tự mua ngoài cửa hàng.
          </p>
        </div>

        <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <motion.div
            v-for="(item, i) in customItems"
            :key="item.id"
            class="rounded-2xl overflow-hidden relative"
            style="background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.07)"
            :initial="{ opacity: 0, scale: 0.92 }"
            :animate="{ opacity: 1, scale: 1 }"
            :transition="{ delay: i * 0.05 }"
          >
            <div class="equipment-custom-photo product-img-bg flex items-center justify-center overflow-hidden">
              <img
                v-if="item.image"
                :src="item.image.startsWith('data:') || item.image.startsWith('http') ? item.image : productImageUrl(item.image)"
                :alt="item.name"
                class="w-full h-full object-cover"
              />
              <span v-else class="text-4xl opacity-30">{{ catIcons[item.category] || '◈' }}</span>
            </div>
            <div class="p-4">
              <div class="text-[10px] font-semibold uppercase tracking-wider mb-1" style="color: #475569">
                {{ categoryLabels[item.category] || item.category }}
              </div>
              <div class="font-bold text-sm mb-1">{{ item.name }}</div>
              <div v-if="item.brand" class="text-xs mb-2" style="color: #64748b">{{ item.brand }}</div>
              <div v-if="item.price" class="mono text-sm font-semibold" style="color: #84cc16">
                {{ formatCurrency(item.price) }}
              </div>
              <p v-if="item.notes" class="text-xs mt-2 line-clamp-2" style="color: #64748b">{{ item.notes }}</p>
              <motion.button
                type="button"
                class="mt-3 w-full text-xs py-2 rounded-lg min-h-[40px]"
                style="background: rgba(239,68,68,0.12); color: #ef4444; border: 1px solid rgba(239,68,68,0.25)"
                :whileTap="{ scale: 0.97 }"
                @click="removeCustom(item.id)"
              >
                Xóa trang bị
              </motion.button>
            </div>
          </motion.div>
        </div>
      </motion.div>
    </AnimatePresence>

    <!-- Custom upload modal -->
    <AnimatePresence>
      <motion.div
        v-if="showForm"
        class="equipment-backdrop fixed inset-0 modal-backdrop flex items-end sm:items-center justify-center p-0 sm:p-4"
        style="z-index: var(--z-modal)"
        :initial="{ opacity: 0 }"
        :animate="{ opacity: 1 }"
        :exit="{ opacity: 0 }"
        @click="showForm = false"
      >
        <motion.div
          class="equipment-form-sheet modal-sheet glass-strong w-full sm:max-w-md max-h-[92dvh] overflow-y-auto p-5 sm:p-6"
          :initial="{ y: '100%', opacity: 0 }"
          :animate="{ y: 0, opacity: 1 }"
          :exit="{ y: '100%', opacity: 0 }"
          :transition="{ type: 'spring', stiffness: 380, damping: 36 }"
          @click.stop
        >
          <div class="drag-handle sm:hidden" />
          <div class="flex items-center justify-between mb-5">
            <h2 class="font-heading text-lg font-extrabold">Thêm trang bị tùy chỉnh</h2>
            <button type="button" class="btn-ghost w-9 h-9 rounded-full text-sm" @click="showForm = false">✕</button>
          </div>

          <div class="space-y-4 pb-safe">
            <div>
              <label class="block uppercase tracking-wider font-semibold text-[11px] mb-1.5" style="color: #64748b">
                Ảnh trang bị
              </label>
              <label
                class="flex flex-col items-center justify-center h-36 rounded-xl cursor-pointer product-img-bg"
                style="border: 1px dashed rgba(255,255,255,0.12)"
              >
                <img
                  v-if="form.image"
                  :src="form.image"
                  alt="Preview"
                  class="w-full h-full object-cover rounded-xl"
                />
                <template v-else>
                  <span class="text-2xl mb-1 opacity-40">📷</span>
                  <span class="text-xs" style="color: #64748b">Chọn ảnh từ máy</span>
                </template>
                <input type="file" accept="image/*" class="hidden" @change="onImagePick" />
              </label>
            </div>

            <FormField v-model="form.name" label="Tên *" placeholder="VD: Vợt Yonex cá nhân" />
            <FormField v-model="form.brand" label="Thương hiệu" placeholder="VD: Yonex" />
            <FormField v-model="form.category" label="Danh mục" type="select" :options="categoryOptions" />
            <FormField v-model="form.price" label="Giá trị (VND)" type="number" placeholder="0" />
            <FormField v-model="form.notes" label="Ghi chú" type="textarea" placeholder="Mô tả thêm..." />

            <p v-if="formError" class="text-red-400 text-sm">{{ formError }}</p>

            <div class="flex gap-3 pt-2 sticky bottom-0 pb-1" style="background: linear-gradient(to top, var(--bg-2) 80%, transparent)">
              <motion.button
                type="button"
                class="flex-1 btn-ghost py-3 rounded-xl text-sm min-h-[48px]"
                :whileTap="{ scale: 0.97 }"
                @click="showForm = false"
              >
                Hủy
              </motion.button>
              <motion.button
                type="button"
                class="flex-1 btn-primary py-3 rounded-xl text-sm min-h-[48px]"
                :disabled="submitting"
                :whileTap="{ scale: 0.97 }"
                @click="submitCustom"
              >
                {{ submitting ? 'Đang lưu...' : 'Lưu' }}
              </motion.button>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>

    <!-- Pick from shop modal -->
    <AnimatePresence>
      <motion.div
        v-if="showPicker"
        class="equipment-backdrop fixed inset-0 modal-backdrop flex items-end sm:items-center justify-center p-0 sm:p-4"
        style="z-index: var(--z-modal)"
        :initial="{ opacity: 0 }"
        :animate="{ opacity: 1 }"
        :exit="{ opacity: 0 }"
        @click="showPicker = false"
      >
        <motion.div
          class="equipment-picker-sheet modal-sheet glass-strong w-full sm:max-w-6xl max-h-[92dvh] flex flex-col overflow-hidden"
          :initial="{ y: '100%', opacity: 0 }"
          :animate="{ y: 0, opacity: 1 }"
          :exit="{ y: '100%', opacity: 0 }"
          :transition="{ type: 'spring', stiffness: 380, damping: 36 }"
          @click.stop
        >
          <div class="drag-handle sm:hidden shrink-0" />
          <div class="flex items-center justify-between px-5 pb-3 shrink-0">
            <div>
              <h2 class="font-heading text-lg font-extrabold">Chọn từ cửa hàng</h2>
              <p class="text-xs mt-0.5" style="color: #64748b">Thêm sản phẩm vào trang bị của bạn</p>
            </div>
            <button type="button" class="btn-ghost w-9 h-9 rounded-full text-sm" @click="showPicker = false">✕</button>
          </div>

          <div class="px-5 pb-3 shrink-0">
            <input
              v-model="pickerSearch"
              type="search"
              placeholder="Tìm sản phẩm..."
              class="input-field w-full rounded-xl px-4 py-2.5 text-sm"
            />
            <div class="equipment-filters" aria-label="Danh mục trang bị">
              <button type="button" class="equipment-filter" :class="{active:pickerCategory===''}" :aria-pressed="pickerCategory===''" @click="changePickerCategory('')">Tất cả</button>
              <button v-for="c in categoryOptions" :key="c.value" type="button" class="equipment-filter" :class="{active:pickerCategory===c.value}" :aria-pressed="pickerCategory===c.value" @click="changePickerCategory(c.value)">
                {{ catIcons[c.value] }} {{ c.label }}
              </button>
            </div>
          </div>

          <div ref="pickerScroll" class="equipment-scroll flex-1 min-h-0 overflow-y-auto px-5 pb-6 space-y-2" @scroll.passive="onPickerScroll">
            <div v-if="pickerLoading && !availableProducts.length" class="text-center py-10">
              <p class="text-sm" style="color: #64748b">Đang tải sản phẩm…</p>
            </div>
            <div v-else-if="availableProducts.length === 0 && !pickerHasMore && !pickerError" class="text-center py-10">
              <p class="text-sm" style="color: #64748b">
                {{ pickerQuery ? 'Không tìm thấy sản phẩm phù hợp' : 'Không còn sản phẩm để thêm' }}
              </p>
            </div>
            <template v-else>
<div class="equipment-picker-grid" :style="virtualGridStyle" :data-loaded-count="availableProducts.length">
              <motion.button
                v-for="p in visibleProducts"
                :key="p.id"
                type="button"
                class="equipment-pick-card"
                :disabled="!!attachingId"
                :aria-label="'Thêm ' + p.name"
                :whileTap="{ scale: 0.98 }"
                @click="pickProduct(p)"
              >
                <div class="equipment-photo">
                  <img v-if="productCoverUrl(p) && !pickerImageErrors.has(productCoverUrl(p))" :src="productCoverUrl(p)" :alt="p.name" loading="eager" decoding="async" @error="pickerImageErrors.add(productCoverUrl(p))" />
                  <span v-else class="equipment-placeholder">{{ catIcons[p.category] || '?' }}</span>
                  <span class="equipment-add">{{ attachingId === p.id ? '…' : '+' }}</span>
                </div>
                <div class="equipment-info">
                  <div class="equipment-brand">{{ p.brand }} · {{ categoryLabels[p.category] || p.category }}</div>
                  <div class="equipment-name">{{ p.name }}</div>
                  <div v-if="Number(p.price)>0" class="equipment-price">{{ formatCurrency(p.price) }}</div>
                </div>
              </motion.button>
              </div>


            </template>
            <div class="equipment-load-state" aria-live="polite">
              <span v-if="pickerLoading">Đang tải thêm sản phẩm…</span>
              <button v-else-if="pickerError" type="button" class="btn-ghost px-4 py-2 rounded-full text-sm" @click="loadPicker()">Thử tải lại</button>
              <span v-else-if="!pickerHasMore && availableProducts.length">Đã hiển thị tất cả sản phẩm</span>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  </div>
</template>

<style scoped>
.equipment-load-state{min-height:38px;display:flex;align-items:center;justify-content:center;color:var(--text-2);font-size:12px;padding:12px 0}
.equipment-backdrop{overflow:hidden;overscroll-behavior:none}
.equipment-picker-sheet{min-height:0;max-height:calc(100dvh - 32px);overflow:hidden}
.equipment-scroll,.equipment-form-sheet{overscroll-behavior:contain;overflow-x:hidden;overflow-y:auto;-webkit-overflow-scrolling:touch}
@media(max-width:639px){.equipment-picker-sheet{max-height:92dvh}}
.equipment-picker-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.equipment-pick-card{display:flex;flex-direction:column;text-align:left;min-width:0;border:1px solid var(--line);border-radius:16px;overflow:hidden;background:var(--bg-1);cursor:pointer;transition:border-color .2s,transform .2s}
.equipment-pick-card:hover{border-color:var(--text);transform:translateY(-2px)}
.equipment-pick-card:disabled{opacity:.6;cursor:wait}
.equipment-photo{position:relative;display:flex;align-items:center;justify-content:center;width:100%;aspect-ratio:1.15;background:#f2f2f2;overflow:hidden;padding:13px}
.equipment-photo img{width:100%;height:100%;object-fit:contain;mix-blend-mode:multiply}
.equipment-placeholder{font-size:52px;color:#555}
.equipment-add{position:absolute;right:9px;top:9px;background:#111;color:#fff;width:32px;height:32px;border-radius:50%;display:grid;place-items:center;font-size:22px;font-weight:500}
.equipment-info{padding:12px;display:flex;flex-direction:column;gap:5px;min-width:0}
.equipment-brand{font-size:10px;letter-spacing:.06em;text-transform:uppercase;font-weight:600;color:var(--text-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.equipment-name{font-size:13px;font-weight:650;line-height:1.35;color:var(--text);display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.equipment-price{font-size:13px;font-weight:600;color:var(--text)}
.equipment-filters{display:flex;gap:7px;flex-wrap:wrap;align-items:center;margin-top:12px}
.equipment-filter{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--line);color:var(--text-2);border-radius:999px;padding:7px 11px;white-space:nowrap;font-size:12px;cursor:pointer}
.equipment-filter.active{background:var(--accent);color:var(--on-accent);border-color:var(--accent)}
.equipment-owned-photo{border-radius:12px;aspect-ratio:1.3}
.equipment-custom-photo{height:auto;aspect-ratio:1.3;background:#f2f2f2;padding:12px}
.equipment-custom-photo img{object-fit:contain}
@media(max-width:1000px){.equipment-picker-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:640px){.equipment-picker-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.equipment-info{padding:9px}.equipment-name{font-size:12px}.equipment-photo{padding:10px}.equipment-filters{flex-wrap:nowrap;overflow-x:auto;padding-bottom:5px}.equipment-add{width:28px;height:28px;font-size:18px}.equipment-picker-grid .equipment-photo{aspect-ratio:1}}
.equipment-scroll{overflow-anchor:none}
.equipment-picker-grid{grid-template-columns:repeat(var(--equipment-columns,4),minmax(0,1fr));gap:var(--equipment-gap,12px);box-sizing:border-box}
.equipment-picker-grid .equipment-pick-card{height:var(--equipment-card-height,310px);min-height:0;box-sizing:border-box}
.equipment-picker-grid .equipment-photo{flex:1;min-height:0;aspect-ratio:auto}
.equipment-picker-grid .equipment-info{flex:0 0 96px;overflow:hidden}
@media(max-width:640px){.equipment-picker-grid .equipment-info{flex-basis:86px}}
</style>
