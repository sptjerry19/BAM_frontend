import axios from 'axios'

const TOKEN_KEY = 'bm_token'
const USER_KEY = 'bm_user'
/** Web Locks name shared by every same-origin tab that renews the session. */
const RENEW_LOCK = 'bm-auth-refresh'
/** Signing in or recovering a password never carries the stored session. */
const SIGN_IN_ENDPOINTS = /^\/?(login|register|forgot-password|reset-password)(?:[/?#]|$)/
/** A 401 from these says nothing about the stored session. */
const PUBLIC_ENDPOINTS = /^\/?(login|register|forgot-password|reset-password)(?:[/?#]|$)|\/games\/cr\//

/** Decodes the JWT payload without verifying it; null when unreadable. */
export function tokenClaims(token) {
  try {
    return JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
  } catch {
    return null
  }
}

const storedToken = () => localStorage.getItem(TOKEN_KEY) || ''

const api = axios.create({
  // Same-origin `/api` when served behind Docker nginx; local vite defaults to :8000
  baseURL: import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:8080/api' : '/api'),
})

api.interceptors.request.use((config) => {
  const token = SIGN_IN_ENDPOINTS.test(String(config.url || '')) ? '' : storedToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  else delete config.headers.Authorization
  config.sentToken = token
  return config
})

function dropSession() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
  window.dispatchEvent(new CustomEvent('auth:logout'))
}

async function renew(stale) {
  // Another tab may have renewed, signed out or changed account while we waited.
  if (!stale || storedToken() !== stale) return
  try {
    const { data } = await api.post('/refresh', null, { skipRenewal: true, timeout: 15000 })
    if (storedToken() !== stale) return
    localStorage.setItem(USER_KEY, JSON.stringify(data.user))
    localStorage.setItem(TOKEN_KEY, data.access_token)
    window.dispatchEvent(new CustomEvent('auth:renewed'))
    // Other tabs see the write a moment later: keep the lock until they can.
    if (navigator.locks) await new Promise((resolve) => setTimeout(resolve, 100))
  } catch (error) {
    const status = error.response?.status
    if (status !== 401 && status !== 403) throw error
    if (storedToken() === stale) dropSession()
  }
}

let renewal = null

/**
 * Renews the session that owns `stale`, once at a time across callers and tabs.
 * Drops the session when the server refuses; rejects (keeping it) on any other failure.
 */
export function renewSession(stale) {
  renewal ||= Promise.resolve(
    navigator.locks ? navigator.locks.request(RENEW_LOCK, () => renew(stale)) : renew(stale),
  ).finally(() => {
    renewal = null
  })
  return renewal
}

async function recoverUnauthorized(error) {
  const config = error.config
  if (!config || config.skipRenewal || PUBLIC_ENDPOINTS.test(String(config.url || ''))) {
    throw error
  }
  const sent = config.sentToken
  if (!sent) {
    if (!storedToken()) dropSession()
    throw error
  }
  if (config.retried) {
    if (storedToken() === sent) dropSession()
    throw error
  }
  if (storedToken() === sent) {
    try {
      await renewSession(sent)
    } catch {
      throw error
    }
  }
  const current = storedToken()
  const account = tokenClaims(sent)?.sub
  // Never replay a request as a different account.
  if (!current || current === sent || account == null || tokenClaims(current)?.sub !== account) {
    throw error
  }
  return api({ ...config, retried: true })
}

/**
 * Unwrap unified API envelope:
 * { success, message, data, meta, errors }
 */
api.interceptors.response.use(
  (response) => {
    const body = response.data
    if (
      body &&
      typeof body === 'object' &&
      !Array.isArray(body) &&
      Object.prototype.hasOwnProperty.call(body, 'success') &&
      Object.prototype.hasOwnProperty.call(body, 'data')
    ) {
      response.api = {
        success: body.success,
        message: body.message,
        meta: body.meta,
        errors: body.errors,
      }
      response.data = body.data
    }
    return response
  },
  (error) => {
    const body = error.response?.data
    if (
      body &&
      typeof body === 'object' &&
      Object.prototype.hasOwnProperty.call(body, 'success')
    ) {
      error.api = {
        success: body.success,
        message: body.message,
        meta: body.meta,
        errors: body.errors ?? body.errors,
        data: body.data,
      }
    }

    if (error.response?.status === 401) return recoverUnauthorized(error)

    return Promise.reject(error)
  },
)

export { TOKEN_KEY }
export default api
