const CHECKOUT_KEY = 'jb_checkout'
export const PAYMENT_METHODS = [
  {
    id: 'cod',
    label: 'Thanh toán khi nhận hàng',
    hint: 'Thanh toán đủ tiền cho đơn vị vận chuyển khi nhận hàng.',
  },
]
export const emptyCheckout = () => ({
  name: '',
  phone: '',
  email: '',
  address: '',
  note: '',
  payment_method: 'cod',
  voucher_code: '',
})
export function readCheckout() {
  try {
    return {
      ...emptyCheckout(),
      ...JSON.parse(sessionStorage.getItem(CHECKOUT_KEY) || '{}'),
    }
  } catch {
    return emptyCheckout()
  }
}
export function writeCheckout(data) {
  sessionStorage.setItem(
    CHECKOUT_KEY,
    JSON.stringify({ ...readCheckout(), ...data }),
  )
}
export function clearCheckout() {
  sessionStorage.removeItem(CHECKOUT_KEY)
}
export const paymentLabel = (id) =>
  PAYMENT_METHODS.find((m) => m.id === id)?.label || id
