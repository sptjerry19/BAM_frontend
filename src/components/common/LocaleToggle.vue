<script setup>
import { useLocale } from '../../composables/useLocale'
import Icon from './Icon.vue'

defineProps({
  class: { type: String, default: '' },
  compact: { type: Boolean, default: false },
})

const { locale, setLocale, t } = useLocale()
</script>

<template>
  <button v-if="compact" type="button" class="icon-btn shrink-0 border-0 bg-transparent" :class="$props.class" :aria-label="locale === 'vi' ? 'Switch to English' : 'Chuyển sang tiếng Việt'" :title="locale === 'vi' ? 'English' : 'Tiếng Việt'" @click="setLocale(locale === 'vi' ? 'en' : 'vi')">
    <Icon name="globe" :size="20" />
    <span class="locale-icon-label" aria-hidden="true">{{ locale.toUpperCase() }}</span>
  </button>
  <div v-else
    class="locale-toggle"
    :class="$props.class"
    role="group"
    :aria-label="t('lang.switchTo')"
  >
    <button
      type="button"
      class="locale-toggle__btn"
      :class="{ 'is-active': locale === 'vi' }"
      :aria-pressed="locale === 'vi'"
      @click="setLocale('vi')"
    >
      {{ t('lang.vi') }}
    </button>
    <button
      type="button"
      class="locale-toggle__btn"
      :class="{ 'is-active': locale === 'en' }"
      :aria-pressed="locale === 'en'"
      @click="setLocale('en')"
    >
      {{ t('lang.en') }}
    </button>
  </div>
</template>

<style scoped>
.locale-icon-label{position:absolute;right:3px;bottom:5px;font-size:9px;font-weight:700;line-height:1;color:var(--text);background:var(--bg);padding:1px 2px;border-radius:3px;letter-spacing:.02em}
</style>
