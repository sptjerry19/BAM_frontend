import api from './client'
const list = async (path, params) => {
  const r = await api.get(path, { params })
  return { rows: r.data, pagination: r.api?.meta?.pagination }
}
export const quoteOrder = (data) =>
  api.post('/orders/quote', data).then((r) => r.data)
export const submitOrder = (data) =>
  api.post('/orders', data).then((r) => r.data)
export const listOrders = (params, admin = false) =>
  list(admin ? '/admin/orders' : '/orders', params)
export const getOrder = (id, access) =>
  api
    .get(`/orders/${id}`, {
      headers: access ? { 'X-Order-Access': access } : {},
    })
    .then((r) => r.data)
export const cancelOrder = (id, reason, access) =>
  api
    .post(
      `/orders/${id}/cancel`,
      { reason },
      { headers: access ? { 'X-Order-Access': access } : {} },
    )
    .then((r) => r.data)
export const transitionOrder = (id, data) =>
  api.patch(`/admin/orders/${id}`, data).then((r) => r.data)
export const listPromotions = (admin = false, params = {}) =>
  list(admin ? '/admin/promotions' : '/promotions', params)
export const savePromotion = (data, id) =>
  (id
    ? api.put(`/admin/promotions/${id}`, data)
    : api.post('/admin/promotions', data)
  ).then((r) => r.data)
export const getWallet = () => api.get('/points/wallet').then((r) => r.data)
export const paymentMethods = () =>
  api.get('/payment-methods').then((r) => r.data)
export const listPayments = (params) => list('/admin/payments', params)
export const paymentAction = (order, action, body, access) => {
  const admin = ['bank', 'complete'].includes(action)
  const path = action === 'start' || action === 'bank' ? action : 'refund'
  return api
    .post(`${admin ? '/admin' : ''}/orders/${order}/payment/${path}`, body, {
      headers: access ? { 'X-Order-Access': access } : {},
    })
    .then((r) => r.data)
}
export const orderError = (e) =>
  e?.api?.message ||
  e?.response?.data?.message ||
  'Không tải được dữ liệu. Vui lòng thử lại.'
export const stateLabel = (status) =>
  ({
    pending: 'Chờ xác nhận',
    confirmed: 'Đã xác nhận',
    packing: 'Đang đóng gói',
    shipped: 'Đang giao',
    delivered: 'Đã giao',
    cancelled: 'Đã hủy',
    expired: 'Hết hạn',
    legacy: 'Đơn cũ',
    cod_due: 'Chờ thu COD',
    awaiting_payment: 'Chờ thanh toán',
    captured: 'Đã thu tiền',
    review: 'Cần đối soát',
    requested: 'Chờ xử lý',
    completed: 'Đã hoàn tiền',
    refunded: 'Đã hoàn tiền',
    amount_mismatch: 'Sai số tiền',
    late_capture: 'Tiền đến sau khi đơn đóng',
    paid: 'Đã thu tiền',
    void: 'Không thu',
    unverified: 'Chưa đối soát',
  })[status] || status
