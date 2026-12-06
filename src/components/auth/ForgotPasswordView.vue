<script setup>
import { ref } from 'vue'
import AuthShell from './AuthShell.vue'
import FormField from '../common/FormField.vue'
import { useAuth } from '../../composables/useAuth'

const { forgotPassword, loading, apiErrorMessage } = useAuth()
const email = ref('')
const error = ref('')
const sent = ref(false)
async function submit() {
  error.value = ''
  if (!email.value.trim()) { error.value = 'Vui lòng nhập email.'; return }
  try {
    await forgotPassword(email.value.trim())
    sent.value = true
  } catch (err) { error.value = apiErrorMessage(err, 'Chưa gửi được yêu cầu. Vui lòng thử lại sau.') }
}
</script>

<template>
  <AuthShell title="Quên mật khẩu" subtitle="Nhận liên kết khôi phục qua email">
    <div v-if="sent" class="space-y-4">
      <p role="status" class="text-sm" style="color: var(--text)">
        Nếu email đã đăng ký, liên kết đặt lại mật khẩu sẽ được gửi vào hộp thư. Kiểm tra cả thư rác.
      </p>
      <p class="text-sm" style="color: var(--text-2)">Liên kết chỉ dùng một lần và có hiệu lực trong 60 phút.</p>
      <button class="btn-text text-sm" @click="sent = false">Gửi lại liên kết</button>
    </div>
    <form v-else class="space-y-4" @submit.prevent="submit">
      <FormField v-model="email" label="Email" type="email" placeholder="you@email.com" />
      <p v-if="error" role="alert" class="text-sm text-red-400">{{ error }}</p>
      <button type="submit" class="btn-primary w-full py-3 rounded-xl text-sm font-bold" :disabled="loading">
        {{ loading ? 'Đang xử lý...' : 'Gửi liên kết khôi phục' }}
      </button>
    </form>
    <RouterLink :to="{ name: 'login' }" class="btn-text block text-center text-sm mt-5">Quay lại đăng nhập</RouterLink>
  </AuthShell>
</template>
