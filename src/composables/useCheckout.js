const CHECKOUT_KEY = 'jb_checkout'

export function checkoutStorageKey(base) {
  if (!localStorage.getItem('bm_token')) return base
  try {
    const user = JSON.parse(localStorage.getItem('bm_user'))
    return user?.id ? base + ':' + user.id : base
  } catch {
    return base
  }
}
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
      ...JSON.parse(sessionStorage.getItem(checkoutStorageKey(CHECKOUT_KEY)) || '{}'),
    }
  } catch {
    return emptyCheckout()
  }
}
export function writeCheckout(data) {
  sessionStorage.setItem(
    checkoutStorageKey(CHECKOUT_KEY),
    JSON.stringify({ ...readCheckout(), ...data }),
  )
}
export function clearCheckout() {
  sessionStorage.removeItem(checkoutStorageKey(CHECKOUT_KEY))
}
export const paymentLabel = (id) =>
  PAYMENT_METHODS.find((m) => m.id === id)?.label || id
