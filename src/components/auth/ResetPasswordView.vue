<script setup>
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AuthShell from './AuthShell.vue'
import FormField from '../common/FormField.vue'
import { useAuth } from '../../composables/useAuth'

const route = useRoute()
const router = useRouter()
const { resetPassword, clearAuth, loading, apiErrorMessage } = useAuth()
const email = ref('')
let token = ''
const validLink = ref(false)
const password = ref('')
const confirmation = ref('')
const error = ref('')
// Keep credentials only in memory; remove the fragment from browser history.
watch(() => route.hash, (hash) => {
  if (!hash) return
  const parameters = new URLSearchParams(window.location.hash.slice(1))
  email.value = parameters.get('email') || ''
  token = parameters.get('token') || ''
  validLink.value = Boolean(email.value && token)
  error.value = ''
  password.value = ''
  confirmation.value = ''
  router.replace({ path: route.path, query: {} })
}, { immediate: true })

async function submit() {
  error.value = ''
  if (password.value.length < 8) { error.value = 'Mật khẩu cần ít nhất 8 ký tự.'; return }
  if (password.value !== confirmation.value) { error.value = 'Xác nhận mật khẩu không khớp.'; return }
  try {
    await resetPassword({ email: email.value, token, password: password.value, password_confirmation: confirmation.value })
    token = ''
    password.value = ''
    confirmation.value = ''
    clearAuth()
    await router.replace({ name: 'login', query: { reason: 'password-reset' } })
  } catch (err) {
    error.value = apiErrorMessage(err, 'Liên kết không hợp lệ hoặc đã hết hạn. Hãy yêu cầu liên kết mới.')
  }
}
</script>

<template>
  <AuthShell title="Đặt lại mật khẩu" subtitle="Tạo mật khẩu mới cho tài khoản">
    <div v-if="!validLink" class="space-y-4">
      <p role="alert" class="text-sm">Liên kết không đầy đủ. Vui lòng mở liên kết từ email hoặc yêu cầu liên kết mới.</p>
      <RouterLink to="/forgot-password" class="btn-text text-sm">Yêu cầu liên kết mới</RouterLink>
    </div>
    <form v-else class="space-y-4" @submit.prevent="submit">
      <p class="text-sm" style="color: var(--text-2)">{{ email }}</p>
      <FormField v-model="password" label="Mật khẩu mới" type="password" />
      <FormField v-model="confirmation" label="Xác nhận mật khẩu mới" type="password" />
      <p v-if="error" role="alert" class="text-sm text-red-400">{{ error }}</p>
      <button type="submit" class="btn-primary w-full py-3 rounded-xl text-sm font-bold" :disabled="loading">
        {{ loading ? 'Đang xử lý...' : 'Lưu mật khẩu mới' }}
      </button>
      <RouterLink to="/forgot-password" class="btn-text block text-center text-sm">Yêu cầu liên kết mới</RouterLink>
    </form>
  </AuthShell>
</template>
