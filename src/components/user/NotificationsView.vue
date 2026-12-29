<script setup>
import { ref, inject, onMounted, onBeforeUnmount } from 'vue'
import { social, socialError } from '../../api/social'
import { useSocialRealtime } from '../../composables/useSocialRealtime'
import '../../styles/social.css'
const items = ref([]),
  before = ref(null),
  error = ref(''),
  loading = ref(false)
const labels = {
  friend_request: 'đã gửi lời mời kết bạn',
  friend_accepted: 'đã chấp nhận kết bạn',
  reaction: 'đã thả cảm xúc vào bài viết',
  comment: 'đã bình luận bài viết',
  tag: 'đã gắn thẻ bạn trong bài viết',
}
const refreshSocialCounts = inject('refreshSocialCounts', () => {})
let disposed = false
async function load(append = false) {
  loading.value = true
  try {
    const data = await social.get('/notifications', {
      before: append ? before.value : undefined,
    })
    if (disposed) return
    items.value = append ? [...items.value, ...data.data] : data.data
    before.value = data.next_before
  } catch (e) {
    error.value = socialError(e)
  } finally {
    loading.value = false
  }
}
const hoverTimers = new Map()
const pendingReads = new Set()
function cancelHover(n) {
  clearTimeout(hoverTimers.get(n.id))
  hoverTimers.delete(n.id)
}
function scheduleRead(n, event) {
  if (event.pointerType !== 'mouse' || n.read_at || pendingReads.has(n.id)) return
  cancelHover(n)
  hoverTimers.set(n.id, setTimeout(() => read(n), 500))
}
async function read(n) {
  cancelHover(n)
  const current = items.value.find((item) => item.id === n.id)
  if (n.read_at || current?.read_at || pendingReads.has(n.id)) return
  pendingReads.add(n.id)
  try {
    await social.put(`/notifications/${n.id}/read`)
    const timestamp = new Date().toISOString()
    n.read_at = timestamp
    const latest = items.value.find((item) => item.id === n.id)
    if (latest) latest.read_at = timestamp
    void refreshSocialCounts()
  } catch (e) {
    if (!disposed) error.value = socialError(e)
  } finally {
    pendingReads.delete(n.id)
  }
}
const unsub = useSocialRealtime().subscribe((e) => {
  if (e.type === 'resync' || e.type === 'NotificationChanged') load()
})
onMounted(() => { load(); void refreshSocialCounts() })
onBeforeUnmount(() => {
  disposed = true
  hoverTimers.forEach((timer) => clearTimeout(timer))
  hoverTimers.clear()
  unsub()
})
</script>
<template>
  <div class="shell py-8 max-w-3xl">
    <header class="flex justify-between gap-3 mb-6">
      <h1 class="text-3xl font-bold">Thông báo</h1>
      <button
        class="btn-text text-sm"
        @click="
          ($event) => {
            social
              .put('/notifications/read')
              .then(() => { load(); void refreshSocialCounts() })
              .catch((e) => (error = socialError(e)))
          }
        "
      >
        Đánh dấu tất cả đã đọc
      </button>
    </header>
    <p v-if="error" role="alert" class="text-sm text-red-400 mb-4">
      {{ error }}
    </p>
    <section class="notice-list" aria-label="Thông báo">
      <article
        v-for="n in items"
        :key="n.id"
        class="notice-item"
        @pointerenter="scheduleRead(n, $event)"
        @pointerleave="cancelHover(n)"
        :class="!n.read_at ? 'notice-item--unread' : ''"
      >
        <RouterLink class="notice-link"
          :to="
            ['reaction', 'comment', 'tag'].includes(n.type)
              ? `/posts/${n.subject_id}`
              : `/users/${n.actor.id}`
          "
          @click="read(n)"
          ><strong>{{ n.actor.name }}</strong>
          {{ labels[n.type] || 'đã tương tác với bạn' }}
          <p class="text-xs mt-2 text-[var(--text-3)]">
            {{ new Date(n.created_at).toLocaleString('vi-VN') }}
          </p></RouterLink
        >
      </article>
      <p v-if="loading" class="p-5 text-sm">Đang tải…</p>
      <p v-else-if="!items.length" class="p-5 text-sm text-[var(--text-3)]">
        Chưa có thông báo.
      </p>
      <button v-if="before" class="btn-text p-4" @click="load(true)">
        Xem thêm
      </button>
    </section>
  </div>
</template>

<style scoped>
.notice-list {
  display: grid;
  gap: 12px;
}
.notice-item {
  background: var(--bg);
  border: 1px solid var(--line);
  border-radius: 14px;
  overflow: hidden;
  transition: border-color 180ms ease, background-color 180ms ease, box-shadow 180ms ease;
}
.notice-item--unread {
  background: var(--bg-2);
  border-inline-start: 3px solid var(--text);
}
.notice-link {
  display: block;
  padding: 18px 20px;
  cursor: pointer;
  line-height: 1.5;
}
.notice-item:focus-within {
  outline: 2px solid var(--text);
  outline-offset: 2px;
}
@media (hover: hover) {
  .notice-item:hover { border-color: var(--text-3); box-shadow: 0 3px 12px #0000000d; }
}
@media (max-width: 640px) {
  .notice-list { gap: 10px; }
  .notice-link { padding: 15px 16px; }
}
@media (prefers-reduced-motion: reduce) {
  .notice-item { transition: none; }
}
</style>