import { ref, computed, readonly } from 'vue'
import {
  login as apiLogin,
  register as apiRegister,
  logout as apiLogout,
  getMe,
  forgotPassword as apiForgot,
  resetPassword as apiReset,
} from '../api'
import { TOKEN_KEY, renewSession, tokenClaims } from '../api/client'

const USER_KEY = 'bm_user'

const token = ref(readStoredToken())
const user = ref(readStoredUser())
const bootstrapped = ref(false)
const loading = ref(false)

/** Last account this tab showed, to spot another tab switching accounts. */
let accountId = user.value?.id ?? null
let adoptTimer

function readStoredToken() {
  return localStorage.getItem(TOKEN_KEY) || ''
}

/** False when the profile belongs to another account than the token. */
function matches(nextToken, nextUser) {
  const sub = tokenClaims(nextToken)?.sub
  return sub == null || String(sub) === String(nextUser.id)
}

function publish(nextToken, nextUser) {
  token.value = nextToken
  if (JSON.stringify(user.value) !== JSON.stringify(nextUser)) user.value = nextUser
  if (nextUser) accountId = nextUser.id
}

function readStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function persist(nextToken, nextUser) {
  publish(nextToken || '', nextUser || null)
  if (nextToken) localStorage.setItem(TOKEN_KEY, nextToken)
  else localStorage.removeItem(TOKEN_KEY)
  if (nextUser) localStorage.setItem(USER_KEY, JSON.stringify(nextUser))
  else localStorage.removeItem(USER_KEY)
}

function applyAuthPayload(payload) {
  persist(payload.access_token, payload.user)
  return payload.user
}

function clearAuth() {
  persist('', null)
}

/** Saves a fetched or edited profile, unless the stored session is no longer its owner's. */
function persistUser(nextUser) {
  const current = readStoredToken()
  if (current && nextUser && matches(current, nextUser)) persist(current, nextUser)
}

/** Follows what another tab (web or game) stored. Only reads, so tabs cannot echo. */
function syncFromStorage() {
  clearTimeout(adoptTimer)
  const nextToken = readStoredToken()
  const nextUser = readStoredUser()
  if (!nextToken) {
    if (!token.value && !user.value) return
    publish('', null)
    window.dispatchEvent(new CustomEvent('auth:logout'))
    return
  }
  if (nextUser && matches(nextToken, nextUser)) {
    const switched = accountId != null && accountId !== nextUser.id
    publish(nextToken, nextUser)
    // Views hold the previous account's data: start them over.
    if (switched) window.location.reload()
    return
  }
  // Token and profile are written one after the other: show nobody until they agree.
  publish('', null)
  adoptTimer = setTimeout(async () => {
    try {
      const me = await getMe()
      const current = readStoredToken()
      if (!current || !matches(current, me)) return
      localStorage.setItem(USER_KEY, JSON.stringify(me))
      syncFromStorage()
    } catch {
      /* the next storage event or reload settles it */
    }
  }, 1000)
}

function apiErrorMessage(err, fallback = 'Đã có lỗi xảy ra') {
  return (
    err?.api?.message ||
    err?.response?.data?.message ||
    (err?.api?.errors && Object.values(err.api.errors).flat()?.[0]) ||
    fallback
  )
}

export function useAuth() {
  const isAuthenticated = computed(() => Boolean(token.value && user.value))
  const isAdmin = computed(() => user.value?.role === 'admin')
  const isUser = computed(() => user.value?.role === 'user')
  const memberId = computed(
    () => user.value?.member_id || user.value?.member?.id || null,
  )

  async function bootstrap() {
    if (bootstrapped.value) return
    if (!token.value) {
      bootstrapped.value = true
      return
    }
    try {
      // An expired session is renewed by the API client on the way.
      persistUser(await getMe())
    } catch {
      /* the client drops refused sessions; anything else keeps the session */
    } finally {
      bootstrapped.value = true
    }
  }

  async function login(email, password) {
    loading.value = true
    try {
      const data = await apiLogin({ email, password })
      return applyAuthPayload(data)
    } finally {
      loading.value = false
    }
  }

  async function register(payload) {
    loading.value = true
    try {
      const data = await apiRegister(payload)
      return applyAuthPayload(data)
    } finally {
      loading.value = false
    }
  }

  async function logout() {
    try {
      if (token.value) await apiLogout()
    } catch {
      /* ignore */
    } finally {
      clearAuth()
    }
  }

  function replaceUser(nextUser) {
    persistUser(nextUser)
  }

  /** Renews the session; rejects, keeping it, when the server cannot be reached. */
  async function refreshAuth() {
    await renewSession(readStoredToken())
    return user.value
  }

  async function forgotPassword(email) {
    loading.value = true
    try {
      return await apiForgot({ email })
    } finally {
      loading.value = false
    }
  }

  async function resetPassword(payload) {
    loading.value = true
    try {
      return await apiReset(payload)
    } finally {
      loading.value = false
    }
  }

  return {
    token: readonly(token),
    user: readonly(user),
    bootstrapped: readonly(bootstrapped),
    loading: readonly(loading),
    isAuthenticated,
    isAdmin,
    isUser,
    memberId,
    bootstrap,
    login,
    register,
    logout,
    forgotPassword,
    resetPassword,
    replaceUser,
    refreshAuth,
    clearAuth,
    apiErrorMessage,
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('auth:logout', () => {
    // Storage is already cleared by whoever signed out; writing here could undo a newer sign-in.
    if (!readStoredToken()) publish('', null)
  })
  window.addEventListener('auth:renewed', syncFromStorage)
  window.addEventListener('storage', (event) => {
    if (event.key === null || event.key === TOKEN_KEY || event.key === USER_KEY) syncFromStorage()
  })
  // A page restored from the back/forward cache has missed storage events.
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) syncFromStorage()
  })
}
