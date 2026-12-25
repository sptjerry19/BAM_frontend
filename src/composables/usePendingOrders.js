import { ref } from 'vue'
import { getOrders } from '../api'

/** Orders waiting for an admin; null until known. Shared by the admin menu and the orders page. */
const pendingOrders = ref(null)

export function usePendingOrders() {
  async function refreshPendingOrders() {
    try {
      const { pagination } = await getOrders({ status: 'pending', per_page: 1 })
      pendingOrders.value = pagination?.total ?? null
    } catch {
      // The menu keeps the last number; the orders page itself shows the error.
    }
  }

  return { pendingOrders, refreshPendingOrders }
}
