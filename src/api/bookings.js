import api from './client'

export async function listBookings(page) {
  const response = await api.get('/bookings', { params: { page } })
  return { rows: response.data, pages: response.api?.meta?.pagination?.last_page || 1 }
}
export const getBooking = id => api.get('/bookings/' + id).then(r => r.data)
export const changeBooking = (id, data) => api.patch('/bookings/' + id, data).then(r => r.data)
export const bookingCalendar = params => api.get('/admin/bookings', { params }).then(r => r.data)
export const placeBooking = data => api.post('/admin/bookings', data).then(r => r.data)
export const closeCourt = data => api.post('/admin/court-closures', data).then(r => r.data)
export const liftClosure = (id, reason) => api.delete('/admin/court-closures/' + id, { data: { reason } })
export const bookingLabel = value => ({
  confirmed: 'Đã xác nhận', pending: 'Đang giữ chỗ', expired: 'Hết hạn', cancelled: 'Đã hủy',
  venue_due: 'Thanh toán tại sân · Chưa thu', paid: 'Đã thu tiền', void: 'Không thu',
  awaiting_payment: 'Chờ thanh toán', unverified: 'Chưa đối soát',
})[value] || value
export const bookingError = e => e?.api?.message || 'Không xử lý được lịch sân. Hãy thử lại.'
