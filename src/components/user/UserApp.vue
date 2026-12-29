<script setup>
import { ref, computed, onMounted, onUnmounted, provide, watch, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { motion, AnimatePresence } from 'motion-v'
import { getMember, attachMemberEquipment, detachMemberEquipment } from '../../api'
import { levelColors, levelLabels } from '../../utils/labels'
import { upload } from '../../utils/uploads'
import { useAuth } from '../../composables/useAuth'
import { useLocale } from '../../composables/useLocale'
import { useSocialRealtime } from '../../composables/useSocialRealtime'
import { useDialogFocus } from '../../composables/useDialogFocus'
import { MAX_QUANTITY } from '../../composables/useCheckout'
import { social } from '../../api/social'
import Icon from '../common/Icon.vue'
import ThemeToggle from '../common/ThemeToggle.vue'
import LocaleToggle from '../common/LocaleToggle.vue'

const CART_KEY = 'jb_cart'
const FAV_KEY = 'jb_favorites'

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

const route = useRoute()
const router = useRouter()
const isHomePreview = computed(() => route.name === "home" || route.name === "home-3d-preview")
const previewHeaderDocked = ref(false)
const previewUtilities = ref(null)
let utilityAnimation
function updatePreviewHeader() {
  if (!isHomePreview.value) return
  const next = innerWidth < 768 || (previewHeaderDocked.value ? window.scrollY > 12 : window.scrollY > 30)
  if (next === previewHeaderDocked.value) return
  const before = previewUtilities.value?.getBoundingClientRect()
  utilityAnimation?.cancel()
  previewHeaderDocked.value = next
  nextTick(() => {
    const el = previewUtilities.value
    if (!el || !before || matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const after = el.getBoundingClientRect()
    if (!after.width || !after.height) return
    const x = Math.max(-160, Math.min(160, before.left - after.left))
    const y = Math.max(-56, Math.min(56, before.top - after.top))
    utilityAnimation = el.animate([{transform: "translate3d("+x+"px,"+y+"px,0)", opacity: 0.55},{transform:"translate3d(0,0,0)",opacity:1}], {duration:340,easing:"cubic-bezier(.2,.75,.2,1)"})
  })
}
const { user: authUser, isAuthenticated, logout } = useAuth()
const { t, locale } = useLocale()
const realtime = useSocialRealtime()
useDialogFocus()
const socialCounts = ref({ messages: 0, notifications: 0 })
let countTimer, countRequest = 0
async function loadSocialCounts() {
  const request = ++countRequest
  if (!authUser.value) { socialCounts.value = { messages: 0, notifications: 0 }; return }
  const id = authUser.value.id
  try { const counts = await social.get('/me/social-counts'); if(authUser.value?.id === id && request === countRequest) socialCounts.value = counts } catch { /* Keep the previous count during transient network failures. */ }
}
provide('refreshSocialCounts', loadSocialCounts)
const unsubscribeCounts = realtime.subscribe(() => { clearTimeout(countTimer); countTimer = setTimeout(loadSocialCounts, 300) })
watch(() => authUser.value?.id, loadSocialCounts, { immediate: true })
onUnmounted(() => { unsubscribeCounts(); clearTimeout(countTimer) })

const user = ref(null)
const cart = ref(readJson(CART_KEY, []))
const favorites = ref(readJson(FAV_KEY, []))
const menuOpen = ref(false)
const accountOpen = ref(false)

const publicNavItems = computed(() => [
  { name: 'home', label: t('nav.home'), icon: 'home' },
  { name: 'courts', label: t('nav.courts'), icon: 'court' },
  { name: 'shop', label: t('nav.shop'), icon: 'shuttlecock' },
  { name: 'news', label: t('nav.news'), icon: 'news' },
  { name: 'rankings', label: t('nav.rankings'), icon: 'trophy' },
  { name: 'cr-lobby', label: t('nav.games'), icon: 'spark' },
  { name: 'top-products', label: t('nav.topProducts'), icon: 'chart' },
  // { name: 'favorites', label: t('nav.favorites'), icon: 'heart' },
])

const accountNavItems = computed(() => [
  { name: 'equipment', label: t('nav.equipment'), icon: 'racket' },
  // { name: 'profile', label: t('nav.profile'), icon: 'user' },
  // { name: 'messages', label: 'Tin nhắn', icon: 'mail' },
  { name: 'notifications', label: 'Thông báo', icon: 'bell' },
])

const navItems = computed(() =>
  isAuthenticated.value ? [...publicNavItems.value, ...accountNavItems.value] : publicNavItems.value,
)

const bottomNavItems = computed(() => [
  { name: 'home', label: t('nav.home'), icon: 'home' },
  { name: 'courts', label: t('nav.courts'), icon: 'court' },
  { name: 'shop', label: t('nav.shop'), icon: 'shuttlecock' },
  { name: 'cart', label: t('nav.cart'), icon: 'bag' },
  ...(isAuthenticated.value
    ? [{ name: 'profile', label: t('nav.profile'), icon: 'user' }]
    : [{ name: 'favorites', label: t('nav.favorites'), icon: 'heart' }]),
])

const year = new Date().getFullYear()

const cartCount = computed(() => cart.value.reduce((s, i) => s + i.qty, 0))

function addToCart(productId) {
  const existing = cart.value.find((i) => i.productId === productId)
  if (existing) existing.qty = Math.min(existing.qty + 1, MAX_QUANTITY)
  else cart.value.push({ productId, qty: 1 })
}

function setCart(items) {
  cart.value = items
}

function toggleFavorite(id) {
  const idx = favorites.value.indexOf(id)
  if (idx >= 0) favorites.value.splice(idx, 1)
  else favorites.value.push(id)
}

function removeFavorite(id) {
  const idx = favorites.value.indexOf(id)
  if (idx >= 0) favorites.value.splice(idx, 1)
}

/** Send guests to login; return true when the action may proceed. */
function requireAuth(redirectTo = route.fullPath) {
  if (isAuthenticated.value) return true
  router.push({
    name: 'login',
    query: redirectTo ? { redirect: redirectTo } : {},
  })
  return false
}

async function addToEquipment(productId) {
  if (!requireAuth(route.fullPath)) return
  if (!user.value?.id || !productId) return
  const equipment = user.value.equipment || []
  if (equipment.includes(productId)) return
  try {
    const updated = await attachMemberEquipment(user.value.id, productId)
    user.value = updated?.equipment ? updated : { ...user.value, equipment: [...equipment, productId] }
  } catch {
    user.value = { ...user.value, equipment: [...equipment, productId] }
  }
}

async function removeFromEquipment(productId) {
  if (!requireAuth(route.fullPath)) return
  if (!user.value?.id || !productId) return
  const equipment = (user.value.equipment || []).filter((id) => id !== productId)
  try {
    const updated = await detachMemberEquipment(user.value.id, productId)
    user.value = updated?.equipment !== undefined ? updated : { ...user.value, equipment }
  } catch {
    user.value = { ...user.value, equipment }
  }
}

function openProductDetail(p) {
  if (!p?.id) return
  router.push({ name: 'product-detail', params: { id: String(p.id) } })
}

provide('user', user)
provide('cart', cart)
provide('addToCart', addToCart)
provide('setCart', setCart)
provide('favorites', favorites)
provide('toggleFavorite', toggleFavorite)
provide('removeFavorite', removeFavorite)
provide('addToEquipment', addToEquipment)
provide('removeFromEquipment', removeFromEquipment)
provide('openProductDetail', openProductDetail)
provide('requireAuth', requireAuth)
provide('goToShop', () => router.push({ name: 'shop' }))

function badgeCount(name) {
  if (name === 'cart') return cartCount.value
  if (name === 'favorites') return favorites.value.length
  if (name === 'messages') return socialCounts.value.messages
  if (name === 'notifications') return socialCounts.value.notifications
  return 0
}

async function onLogout() {
  menuOpen.value = false
  accountOpen.value = false
  await logout()
  user.value = null
  router.push({ name: 'home' })
}

async function loadMember() {
  user.value = null
  if (!isAuthenticated.value || !authUser.value) return

  const memberId = authUser.value.member_id || authUser.value.member?.id
  if (memberId) {
    try {
      user.value = await getMember(memberId)
      return
    } catch {
      /* fallback below */
    }
  }
  if (authUser.value.member) {
    user.value = authUser.value.member
  } else {
    user.value = {
      id: authUser.value.member_id || `u_${authUser.value.id}`,
      name: authUser.value.name,
      email: authUser.value.email,
      avatar: upload(1),
      level: 'beginner',
      points: 0,
      matches: 0,
      wins: 0,
      total_cost: 0,
      equipment: [],
      status: 'active',
    }
  }
}

function onWindowClick(e) {
  if (!accountOpen.value) return
  if (!e.target.closest?.('[data-account-menu]')) accountOpen.value = false
}

function onEscape(e) {
  if (e.key !== 'Escape') return
  menuOpen.value = false
  accountOpen.value = false
}

watch(
  cart,
  (items) => {
    localStorage.setItem(CART_KEY, JSON.stringify(items))
  },
  { deep: true },
)

watch(
  favorites,
  (items) => {
    localStorage.setItem(FAV_KEY, JSON.stringify(items))
  },
  { deep: true },
)

watch(menuOpen, (open) => {
  document.body.classList.toggle('is-locked', open)
})

watch(
  () => route.fullPath,
  () => {
    menuOpen.value = false
    accountOpen.value = false
  },
)

watch(isHomePreview, (enabled) => {
  utilityAnimation?.cancel()
  if (!enabled) previewHeaderDocked.value = false
  else nextTick(updatePreviewHeader)
})

watch(isAuthenticated, () => {
  loadMember()
})

onMounted(() => {
  window.addEventListener('click', onWindowClick)
  window.addEventListener('keydown', onEscape)
  updatePreviewHeader()
  window.addEventListener('scroll', updatePreviewHeader, { passive: true })
  window.addEventListener('resize', updatePreviewHeader, { passive: true })
  loadMember()
})

onUnmounted(() => {
  window.removeEventListener('click', onWindowClick)
  window.removeEventListener('keydown', onEscape)
  window.removeEventListener('scroll', updatePreviewHeader)
  window.removeEventListener('resize', updatePreviewHeader)
  utilityAnimation?.cancel()
  document.body.classList.remove('is-locked')
})
</script>

<template>
  <div class="min-h-[100dvh]" style="background: var(--bg)">
    <a class="skip-link" href="#main">{{ t('skipToContent') }}</a>

    <div v-if="route.name !== 'portfolio'" class="pre-nav" :aria-label="t('nav.secondaryLinks')">
      <div class="shell pre-nav__inner">
        <a href="#main">{{ t('nav.findCourt') }}</a>
        <a href="#main">{{ t('nav.support') }}</a>
        <RouterLink
          v-if="!isAuthenticated"
          :to="{ name: 'login', query: { redirect: route.fullPath } }"
        >
          {{ t('nav.login') }}
        </RouterLink>
        <RouterLink v-else :to="{ name: 'profile' }">{{ t('nav.account') }}</RouterLink>
        <LocaleToggle v-if="!isHomePreview" />
        <ThemeToggle v-if="!isHomePreview" />
        <div v-if="isHomePreview" v-show="!previewHeaderDocked" id="jb-preview-utilities-top" class="shrink-0" />
      </div>
    </div>

    <header v-if="route.name !== 'portfolio'" class="top-nav">
      <div class="shell jb-header-row flex items-center gap-2 md:gap-5 h-[60px] md:h-[64px]">
        <button
          type="button"
          class="icon-btn shrink-0 md:hidden border-0 bg-transparent"
          :aria-label="t('nav.openMenu')"
          @click.stop="menuOpen = true"
        >
          <Icon name="menu" :size="22" />
        </button>

        <RouterLink
          :to="{ name: 'home' }"
          class="shrink-0"
          :aria-label="t('nav.homeAria')"
        >
          <span class="font-heading text-[20px] sm:text-[22px] md:text-[24px] font-bold tracking-tight">
            JBadminton
          </span>
        </RouterLink>

        <nav class="hidden md:flex min-w-0 overflow-x-auto items-center gap-4 xl:gap-8 ml-4 xl:ml-8" :aria-label="t('nav.mainNav')">
          <RouterLink
            v-for="item in navItems.filter((n) => n.name !== 'home' && n.name !== 'notifications')"
            :key="item.name"
            :to="{ name: item.name }"
            class="nav-link"
          >
            {{ item.label }}
            <span
              v-if="badgeCount(item.name) > 0"
              class="mono text-[10px] px-1.5 py-px rounded"
              style="background: var(--accent-soft); color: var(--text)"
            >
              {{ badgeCount(item.name) }}
            </span>
          </RouterLink>
        </nav>

        <div class="flex-1" />
        <div v-if="isHomePreview" v-show="previewHeaderDocked" id="jb-preview-utilities-bottom" class="shrink-0" />
        <Teleport v-if="isHomePreview" defer :to="previewHeaderDocked ? '#jb-preview-utilities-bottom' : '#jb-preview-utilities-top'">
          <div ref="previewUtilities" class="jb-preview-utilities" :class="{ 'is-docked': previewHeaderDocked }">
            <LocaleToggle :compact="previewHeaderDocked" />
            <ThemeToggle :class="previewHeaderDocked ? 'border-0 bg-transparent' : ''" />
          </div>
        </Teleport>

        <RouterLink
          :to="{ name: 'favorites' }"
          class="icon-btn shrink-0 border-0 bg-transparent"
          :aria-label="t('nav.favoritesAria', { n: favorites.length })"
        >
          <Icon name="heart" :size="20" />
          <span v-if="favorites.length" class="count-badge">{{ favorites.length }}</span>
        </RouterLink>

        <RouterLink
          :to="{ name: 'cart' }"
          class="icon-btn shrink-0 border-0 bg-transparent"
          :aria-label="t('nav.cartAria', { n: cartCount })"
        >
          <Icon name="bag" :size="20" />
          <motion.span
            v-if="cartCount > 0"
            class="count-badge"
            :initial="{ scale: 0 }"
            :animate="{ scale: 1 }"
            :transition="{ type: 'spring', stiffness: 420, damping: 22 }"
          >
            {{ cartCount }}
          </motion.span>
        </RouterLink>

        <RouterLink
          v-if="!isAuthenticated"
          :to="{ name: 'login', query: { redirect: route.fullPath } }"
          class="icon-btn jb-header-login shrink-0 border-0 bg-transparent"
          :aria-label="t('nav.login')"
          :title="t('nav.login')"
        >
          <Icon name="user" :size="20" />
        </RouterLink>
        <RouterLink
          v-else
          :to="{ name: 'profile' }"
          class="icon-btn jb-header-mobile-account shrink-0 border-0 bg-transparent md:hidden"
          :aria-label="t('nav.account')"
          :title="t('nav.account')"
        >
          <img v-if="user?.avatar" :src="user.avatar" :alt="user.name" class="w-7 h-7 rounded-full object-cover" />
          <Icon v-else name="user" :size="20" />
        </RouterLink>

        <RouterLink v-if="isAuthenticated" :to="{ name: 'notifications' }"
          class="icon-btn shrink-0 border-0 bg-transparent hidden md:inline-flex"
          :aria-label="(locale === 'en' ? 'Notifications' : 'Thông báo') + (badgeCount('notifications') ? ', ' + badgeCount('notifications') : '')"
          :title="locale === 'en' ? 'Notifications' : 'Thông báo'"
        >
          <Icon name="bell" :size="20" />
          <span v-if="badgeCount('notifications')>0" class="count-badge">{{ badgeCount('notifications') }}</span>
        </RouterLink>

        <div v-if="isAuthenticated" class="relative hidden md:block" data-account-menu>
          <button
            type="button"
            class="flex items-center gap-2 pl-1 pr-2 py-1 rounded-full transition-opacity hover:opacity-70"
            :aria-expanded="accountOpen"
            aria-haspopup="menu"
            @click="accountOpen = !accountOpen"
          >
            <img
              v-if="user"
              :src="user.avatar"
              :alt="`Ảnh đại diện của ${user.name}`"
              class="w-8 h-8 rounded-full object-cover"
            />
            <span v-else class="w-8 h-8 rounded-full skeleton" />
            <Icon name="chevronDown" :size="15" />
          </button>

          <AnimatePresence>
            <motion.div
              v-if="accountOpen"
              role="menu"
              class="absolute right-0 mt-2 w-60 p-2 glass-strong"
              style="border-radius: var(--r-md); z-index: var(--z-nav); border: 1px solid var(--line)"
              :initial="{ opacity: 0, y: -6, scale: 0.97 }"
              :animate="{ opacity: 1, y: 0, scale: 1 }"
              :exit="{ opacity: 0, y: -6, scale: 0.97 }"
              :transition="{ duration: 0.18 }"
            >
              <div v-if="user" class="px-3 py-2.5 mb-1" style="border-bottom: 1px solid var(--line)">
                <div class="text-[13px] font-semibold truncate">{{ user.name }}</div>
                <div class="flex items-center gap-2 mt-1">
                  <span class="mono text-[11px]" style="color: var(--text-2)">
                    {{ user.points.toLocaleString('vi-VN') }} điểm
                  </span>
                  <span style="color: var(--text-3)">·</span>
                  <span class="text-[11px]" style="color: var(--text-3)">{{ levelLabels[user.level] }}</span>
                </div>
              </div>
              <RouterLink
                :to="{ name: 'profile' }"
                role="menuitem"
                class="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13px] transition-colors hover:bg-[var(--accent-soft)]"
              >
                <Icon name="user" :size="17" />
                Hồ sơ của tôi
              </RouterLink>
              <a
                href="/portfolio"
                target="_blank"
                rel="noopener noreferrer"
                role="menuitem"
                class="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13px] transition-colors hover:bg-[var(--accent-soft)]"
              >
                <Icon name="briefcase" :size="17" />
                Portfolio
              </a>
              <RouterLink :to="{ name: 'messages' }" role="menuitem" class="w-full flex px-3 py-2.5 rounded-lg text-[13px] hover:bg-[var(--accent-soft)]">Tin nhắn</RouterLink>
              <RouterLink :to="{ name: 'notifications' }" role="menuitem" class="w-full flex px-3 py-2.5 rounded-lg text-[13px] hover:bg-[var(--accent-soft)]">Thông báo</RouterLink>
              <RouterLink
                :to="{ name: 'equipment' }"
                role="menuitem"
                class="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13px] transition-colors hover:bg-[var(--accent-soft)]"
              >
                <Icon name="racket" :size="17" />
                {{ t('nav.equipment') }}
              </RouterLink>
              <RouterLink
                :to="{ name: 'favorites' }"
                role="menuitem"
                class="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13px] transition-colors hover:bg-[var(--accent-soft)]"
              >
                <Icon name="heart" :size="17" />
                {{ t('nav.favorites') }}
              </RouterLink>
              <button
                type="button"
                role="menuitem"
                class="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13px] text-left transition-colors hover:bg-[var(--accent-soft)]"
                style="color: #ef4444"
                @click="onLogout"
              >
                <Icon name="logout" :size="17" />
                {{ t('nav.logout') }}
              </button>
            </motion.div>
          </AnimatePresence>
        </div>

      </div>
    </header>

    <AnimatePresence>
      <motion.div
        v-if="menuOpen"
        key="user-backdrop"
        class="fixed inset-0 md:hidden modal-backdrop"
        style="z-index: var(--z-drawer)"
        :initial="{ opacity: 0 }"
        :animate="{ opacity: 1 }"
        :exit="{ opacity: 0 }"
        @click="menuOpen = false"
      />
      <motion.aside
        v-if="menuOpen"
        key="user-drawer"
        class="fixed inset-y-0 right-0 w-[min(320px,90vw)] flex flex-col md:hidden"
        style="z-index: var(--z-drawer); background: var(--bg-1); border-left: 1px solid var(--line); box-shadow: var(--shadow-lg)"
        :initial="{ x: '100%' }"
        :animate="{ x: 0 }"
        :exit="{ x: '100%' }"
        :transition="{ type: 'spring', stiffness: 380, damping: 36 }"
      >
        <div class="p-5 flex items-start justify-between gap-3" style="border-bottom: 1px solid var(--line)">
          <div v-if="user" class="flex items-center gap-3 min-w-0">
            <img
              :src="user.avatar"
              :alt="`Ảnh đại diện của ${user.name}`"
              class="w-12 h-12 rounded-2xl object-cover shrink-0"
              :style="{ border: `2px solid ${levelColors[user.level]}55` }"
            />
            <div class="min-w-0">
              <div class="font-heading font-bold text-sm truncate">{{ user.name }}</div>
              <div class="mono text-xs" style="color: var(--accent)">
                {{ user.points.toLocaleString('vi-VN') }} điểm
              </div>
            </div>
          </div>
          <div v-else class="min-w-0">
            <div class="font-heading font-bold text-sm">Chào bạn</div>
            <div class="text-xs mt-1" style="color: var(--text-3)">{{ t('nav.loginHint') }}</div>
          </div>
          <button
            type="button"
            class="icon-btn shrink-0"
            :aria-label="t('nav.closeMenu')"
            @click="menuOpen = false"
          >
            <Icon name="close" :size="18" />
          </button>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3 px-5 py-3" style="border-bottom: 1px solid var(--line)">
          <LocaleToggle />
          <ThemeToggle />
        </div>

        <nav class="flex-1 p-3 space-y-1 overflow-y-auto" :aria-label="t('nav.mobileNav')">
          <RouterLink
            v-for="item in navItems"
            :key="item.name"
            :to="{ name: item.name }"
            class="drawer-link w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl"
          >
            <Icon :name="item.icon" :size="19" />
            <span class="flex-1 text-sm">{{ item.label }}</span>
            <span v-if="badgeCount(item.name) > 0" class="mono text-xs">{{ badgeCount(item.name) }}</span>
          </RouterLink>
        </nav>

        <div class="p-3 pb-[max(12px,env(safe-area-inset-bottom))]" style="border-top: 1px solid var(--line)">
          <button
            v-if="isAuthenticated"
            type="button"
            class="w-full flex items-center justify-center gap-2.5 px-4 py-3.5 rounded-2xl btn-ghost text-sm"
            @click="onLogout"
          >
            <Icon name="logout" :size="17" />
            {{ t('nav.logout') }}
          </button>
          <RouterLink
            v-else
            :to="{ name: 'login', query: { redirect: route.fullPath } }"
            class="btn-primary w-full flex items-center justify-center gap-2.5 px-4 py-3.5 rounded-2xl text-sm"
            @click="menuOpen = false"
          >
            {{ t('nav.login') }}
          </RouterLink>
        </div>
      </motion.aside>
    </AnimatePresence>

    <main id="main" :class="route.name === 'portfolio' ? '' : 'pb-28 md:pb-0'">
      <RouterView v-slot="{ Component, route: current }">
        <AnimatePresence mode="wait">
          <motion.div
            :key="current.path"
            :initial="{ opacity: 0, y: 14 }"
            :animate="{ opacity: 1, y: 0 }"
            :exit="{ opacity: 0, y: -8 }"
            :transition="{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }"
          >
            <component :is="Component" v-if="current.meta.fullBleed" />
            <div v-else class="shell py-9 sm:py-14">
              <component :is="Component" />
            </div>
          </motion.div>
        </AnimatePresence>
      </RouterView>
    </main>

    <footer v-if="route.name !== 'portfolio'" class="site-footer">
      <div class="shell site-footer__grid">
        <nav :aria-label="t('footer.shop')">
          <h2>{{ t('footer.shop') }}</h2>
          <ul>
            <li><RouterLink :to="{ name: 'courts' }">{{ t('footer.bookCourt') }}</RouterLink></li>
            <li><RouterLink :to="{ name: 'shop' }">{{ t('footer.store') }}</RouterLink></li>
            <li><RouterLink :to="{ name: 'top-products' }">{{ t('footer.top10') }}</RouterLink></li>
            <li><RouterLink :to="{ name: 'favorites' }">{{ t('footer.favorites') }}</RouterLink></li>
            <li><RouterLink :to="{ name: 'cart' }">{{ t('footer.cart') }}</RouterLink></li>
          </ul>
        </nav>
        <nav :aria-label="t('footer.account')">
          <h2>{{ t('footer.account') }}</h2>
          <ul>
            <li>
              <RouterLink
                :to="isAuthenticated ? { name: 'profile' } : { name: 'login' }"
              >
                {{ isAuthenticated ? t('footer.profile') : t('footer.login') }}
              </RouterLink>
            </li>
            <li><RouterLink :to="{ name: 'equipment' }">{{ t('footer.equipment') }}</RouterLink></li>
            <li><a href="#main">{{ t('footer.orders') }}</a></li>
          </ul>
        </nav>
        <nav :aria-label="t('footer.community')">
          <h2>{{ t('footer.community') }}</h2>
          <ul>
            <li><RouterLink :to="{ name: 'news' }">{{ t('footer.news') }}</RouterLink></li>
            <li><RouterLink :to="{ name: 'rankings' }">{{ t('footer.rankings') }}</RouterLink></li>
            <li><a href="#main">{{ t('footer.contact') }}</a></li>
            <li><a href="#main">{{ t('footer.policy') }}</a></li>
          </ul>
        </nav>
        <div>
          <h2>JBadminton</h2>
          <p>
            {{ t('footer.blurb') }}
          </p>
          <p class="site-footer__phone">024 7109 4482 · 6:00–22:30</p>
        </div>
      </div>
      <div class="shell site-footer__legal">
        <span>© {{ year }} JBadminton, Inc. All Rights Reserved</span>
        <span>Số 27 Trần Thái Tông, Cầu Giấy, Hà Nội</span>
      </div>
    </footer>

    <nav
      v-if="route.name !== 'portfolio'"
      class="md:hidden fixed bottom-0 inset-x-0 bottom-nav-blur pb-safe"
      style="z-index: var(--z-sticky)"
      :aria-label="t('nav.bottomNav')"
    >
      <div class="flex px-1.5 pt-2">
        <RouterLink
          v-for="item in bottomNavItems"
          :key="item.name"
          :to="{ name: item.name }"
          class="bottom-link relative flex flex-col items-center justify-center gap-1.5 py-2 rounded-2xl min-h-[54px] flex-1"
        >
          <Icon :name="item.icon" :size="20" />
          <span class="text-[10.5px] font-semibold leading-none">{{ item.label }}</span>
          <span
            v-if="badgeCount(item.name) > 0"
            class="absolute top-1 right-[22%] min-w-[16px] h-4 px-1 rounded-full mono text-[9.5px] font-bold flex items-center justify-center"
            style="background: var(--accent); color: #0a1200"
          >
            {{ badgeCount(item.name) }}
          </span>
        </RouterLink>
      </div>
    </nav>
  </div>
</template>
<style scoped>
.jb-preview-utilities{display:inline-flex;align-items:center;gap:10px;white-space:nowrap;will-change:transform}
.jb-preview-utilities.is-docked{gap:20px;align-items:center}
.jb-preview-utilities :deep(button),.jb-preview-utilities :deep(button *){cursor:pointer}
.jb-preview-utilities.is-docked :deep(.icon-btn){border:0;background:transparent;flex-shrink:0;width:42px;height:42px;min-width:42px;display:inline-flex;align-items:center;justify-content:center}
.jb-preview-utilities.is-docked :deep(.theme-toggle svg){width:20px;height:20px}
@media(max-width:767px){.jb-preview-utilities{gap:3px}.jb-preview-utilities.is-docked{gap:8px}.jb-preview-utilities.is-docked :deep(.icon-btn){width:34px;height:42px;min-width:34px}.jb-preview-utilities :deep(.locale-toggle){height:30px}.jb-preview-utilities :deep(.locale-toggle__btn){min-width:25px;height:24px;padding:0 5px;font-size:10px}.jb-preview-utilities :deep(.theme-toggle){width:30px;height:30px;min-width:30px}}
.jb-header-login,.jb-header-mobile-account{cursor:pointer}
@media(max-width:767px){
  .jb-header-row{gap:4px;padding-inline:10px}
  .jb-header-row :deep(.icon-btn){width:36px;min-width:36px;height:42px;flex-shrink:0}
  .jb-header-row .jb-preview-utilities.is-docked{gap:4px}
  .jb-header-row .jb-preview-utilities.is-docked :deep(.icon-btn){width:34px;min-width:34px;height:42px}
  .jb-header-row :deep(.font-heading){font-size:19px;white-space:nowrap}
}
@media(max-width:359px){
  .jb-header-row{gap:3px;padding-inline:8px}
  .jb-header-row :deep(.icon-btn),.jb-header-row .jb-preview-utilities.is-docked :deep(.icon-btn){width:29px;min-width:29px;height:42px}
  .jb-header-row :deep(.font-heading){font-size:16px}
  .jb-header-row .jb-preview-utilities.is-docked{gap:3px}
}
</style>
