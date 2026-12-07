import { ref, watch } from 'vue'
import api from '../api/client'

const cartKey = 'jb_cart'
const favoritesKey = 'jb_favorites'
const importKey = 'jb_storefront_import'

function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}

function guestState() {
  const lines = read(cartKey, [])
  const keys = read(favoritesKey, [])
  return {
    revision: 0,
    cart: (Array.isArray(lines) ? lines : []).filter(line => Number.isSafeInteger(Number(line?.productId)) && Number(line.productId) > 0 && Number(line.qty) >= 1)
      .slice(0, 100).map(line => ({ productId: Number(line.productId), qty: Math.min(99, Math.trunc(Number(line.qty))) })),
    // All legacy save actions came from product details and the shop.
    favorites: [...new Set((Array.isArray(keys) ? keys : []).map(value => /^\d+$/.test(value) ? 'product:' + value : value)
      .filter(value => /^(product|court):[1-9]\d{0,17}$/.test(value)))].slice(0, 200),
  }
}

export function useStorefront(authUser) {
  const cart = ref([])
  const favorites = ref([])
  const error = ref('')
  const loading = ref(false)
  const member = () => authUser.value?.id ?? null
  let state
  let version = 0
  let queue = Promise.resolve()
  let pendingLoad = Promise.resolve()

  function assign(next) {
    state = next
    cart.value = next.cart
    favorites.value = next.favorites
  }

  function load() {
    pendingLoad = loadState()
    return pendingLoad
  }

  async function loadState() {
    const request = ++version
    const owner = member()
    error.value = ''
    if (!owner) {
      loading.value = false
      assign(read(importKey, null) ? { revision: 0, cart: [], favorites: [] } : guestState())
      return
    }

    loading.value = true
    assign({ revision: 0, cart: [], favorites: [] })
    try {
      const guest = guestState()
      let migration = read(importKey, null)
      let response
      if ((guest.cart.length || guest.favorites.length) && (!migration || migration.owner === owner)) {
        migration ??= { owner, id: crypto.randomUUID() }
        localStorage.setItem(importKey, JSON.stringify(migration))
        response = await api.put('/me/storefront', { request_id: migration.id, cart: guest.cart, favorites: guest.favorites })
        if (read(importKey, null)?.id === migration.id) {
          localStorage.removeItem(cartKey)
          localStorage.removeItem(favoritesKey)
          localStorage.removeItem(importKey)
        }
      } else {
        response = await api.get('/me/storefront')
      }
      if (request === version) assign(response.data)
    } catch {
      if (request === version) error.value = 'Chưa tải được giỏ hàng và yêu thích. Hãy thử lại.'
    } finally {
      if (request === version) loading.value = false
    }
  }

  function change(update) {
    const request = version
    const owner = member()
    queue = queue.then(async () => {
      if (request !== version || loading.value) return
      if (owner && error.value) {
        await load()
        return false
      }
      try {
        if (!owner) {
          if (read(importKey, null)) {
            error.value = 'Giỏ khách đang chờ đồng bộ. Hãy đăng nhập lại tài khoản vừa dùng.'
            return
          }
          assign({ ...state, ...update(state) })
          localStorage.setItem(cartKey, JSON.stringify(cart.value))
          localStorage.setItem(favoritesKey, JSON.stringify(favorites.value))
          return true
        }
        let response
        try {
          response = await api.put('/me/storefront', { revision: state.revision, ...update(state) })
        } catch (e) {
          if (e.response?.status !== 409 || request !== version) throw e
          const latest = (await api.get('/me/storefront')).data
          if (request !== version) return
          assign(latest)
          response = await api.put('/me/storefront', { revision: latest.revision, ...update(latest) })
        }
        if (request !== version) return false
        assign(response.data)
        return true
      } catch {
        if (request === version) error.value = 'Chưa lưu được thay đổi giỏ hàng hoặc yêu thích. Hãy thử lại.'
        return false
      }
    })
    return queue
  }

  watch(member, load, { immediate: true, flush: 'sync' })
  return { cart, favorites, error, loading, load, change, ready: () => pendingLoad }
}
