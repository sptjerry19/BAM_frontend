import api from './client'

const BASE = '/admin/content-studio'

// client.js already unwraps the { success, data, meta } envelope into `r.data`;
// pagination (if any) is left in `r.api.meta.pagination`.
const unwrap = (r) => ({ data: r.data, pagination: r.api?.meta?.pagination ?? null })
// review decisions also show the server's message
const withMessage = (r) => ({ data: r.data, message: r.api?.message ?? '' })

export const contentStudio = {
  overview: () => api.get(`${BASE}/overview`).then(unwrap),
  contents: (params) => api.get(`${BASE}/contents`, { params }).then(unwrap),
  createDraft: (body) => api.post(`${BASE}/contents`, body).then(unwrap),
  editDraft: (id, body) => api.patch(`${BASE}/contents/${id}`, body).then(unwrap),
  content: (id) => api.get(`${BASE}/contents/${id}`).then(unwrap),
  calendar: (params) => api.get(`${BASE}/calendar`, { params }).then(unwrap),
  review: (id) => api.get(`${BASE}/contents/${id}/review`).then(unwrap),
  slide: (id, index) => api.get(`${BASE}/contents/${id}/slides/${index}`, { responseType: 'blob' }).then((r) => r.data),
  video: (id) => api.get(`${BASE}/contents/${id}/video`, { responseType: 'blob' }).then((r) => r.data),
  approve: (id, body) => api.post(`${BASE}/contents/${id}/approve`, body).then(withMessage),
  retry: (id) => api.post(`${BASE}/contents/${id}/retry`).then(withMessage),
  cancel: (id, body) => api.post(`${BASE}/contents/${id}/cancel`, body).then(withMessage),
  sources: (params) => api.get(`${BASE}/sources`, { params }).then(unwrap),
  registerSource: (body) => api.post(`${BASE}/sources`, body).then(unwrap),
  updateRights: (id, body) => api.patch(`${BASE}/sources/${id}/rights`, body).then(unwrap),
  uploadSource: (id, body) => api.post(`${BASE}/sources/${id}/media`, body).then(unwrap),
  runs: (params) => api.get(`${BASE}/pipeline-runs`, { params }).then(unwrap),
  run: (id) => api.get(`${BASE}/pipeline-runs/${id}`).then(unwrap),
  settings: () => api.get(`${BASE}/settings`).then(unwrap),
  updateSettings: (body) => api.patch(`${BASE}/settings`, body).then(unwrap),
  tiktok: () => api.get(`${BASE}/tiktok`).then(unwrap),
  tiktokConnect: () => api.post(`${BASE}/tiktok/connect`).then(unwrap),
  tiktokDisconnect: () => api.delete(`${BASE}/tiktok`).then(withMessage),
  publishPreview: (id) => api.get(`${BASE}/contents/${id}/publish`).then(unwrap),
  publish: (id, body) => api.post(`${BASE}/contents/${id}/publications`, body).then(withMessage),
  publishManual: (id, body) => api.post(`${BASE}/contents/${id}/publications/manual`, body).then(withMessage),
  publications: (params) => api.get(`${BASE}/publications`, { params }).then(unwrap),
  cancelPublication: (id) => api.post(`${BASE}/publications/${id}/cancel`).then(withMessage),
  resolvePublication: (id, body) => api.post(`${BASE}/publications/${id}/resolve`, body).then(withMessage),
  saveMetrics: (id, body) => api.post(`${BASE}/publications/${id}/metrics`, body).then(withMessage),
  analytics: (params) => api.get(`${BASE}/analytics`, { params }).then(unwrap),
  pause: (reason) => api.post(`${BASE}/automation/pause`, { reason }).then(unwrap),
  resume: () => api.post(`${BASE}/automation/resume`).then(unwrap),
}

export function contentStudioError(e) {
  const first = e?.api?.errors && Object.values(e.api.errors).flat()[0]
  return first || e?.api?.message || e?.message || 'Có lỗi xảy ra'
}
