<script setup>
import { ref, watch, onMounted, onUnmounted } from 'vue'
import { motion, AnimatePresence } from 'motion-v'

const props = defineProps({
  /** App auth/bootstrap ready — intro waits for this before exiting. */
  ready: { type: Boolean, default: false },
})

const emit = defineEmits(['content-ready'])

const STORAGE_KEY = 'jb_intro_seen'
const BRAND = 'JBadminton'
const letters = BRAND.split('')

const reducedMotion =
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

const visible = ref(false)
const phase = ref('enter') // enter | hold | exit
const animDone = ref(false)
let timers = []

function later(fn, ms) {
  const id = setTimeout(fn, ms)
  timers.push(id)
  return id
}

function markSeen() {
  try {
    sessionStorage.setItem(STORAGE_KEY, '1')
  } catch {
    /* private mode */
  }
}

function finish() {
  if (phase.value === 'exit') return
  phase.value = 'exit'
  emit('content-ready')
  markSeen()
  later(() => {
    visible.value = false
    document.documentElement.classList.remove('intro-lock')
  }, reducedMotion ? 220 : 720)
}

function tryFinish() {
  if (animDone.value && props.ready) finish()
}

function skip() {
  animDone.value = true
  finish()
}

onMounted(() => {
  let seen = false
  try {
    seen = sessionStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    seen = false
  }

  if (seen) {
    emit('content-ready')
    animDone.value = true
    return
  }

  visible.value = true
  document.documentElement.classList.add('intro-lock')

  if (reducedMotion) {
    later(() => {
      emit('content-ready')
      animDone.value = true
      tryFinish()
    }, 500)
    return
  }

  // Enter → hold → ready to leave once bootstrap also done
  later(() => {
    phase.value = 'hold'
    emit('content-ready')
  }, 2100)
  later(() => {
    animDone.value = true
    tryFinish()
  }, 2650)
})

watch(
  () => props.ready,
  () => tryFinish(),
)

onUnmounted(() => {
  timers.forEach(clearTimeout)
  document.documentElement.classList.remove('intro-lock')
})
</script>

<template>
  <AnimatePresence>
    <motion.div
      v-if="visible"
      class="site-intro"
      role="dialog"
      aria-label="Giới thiệu JBadminton"
      aria-modal="true"
      :initial="{ opacity: 1 }"
      :animate="{ opacity: 1 }"
      :exit="{ opacity: 0, y: '-8%' }"
      :transition="{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }"
    >
      <div class="site-intro__bg" aria-hidden="true">
        <div class="site-intro__lines court-lines" />
        <div class="site-intro__glow" />
        <div class="site-intro__vignette" />
      </div>

      <div class="site-intro__stage">
        <!-- Brand mark -->
        <div class="site-intro__mark">
          <span class="site-intro__mark-ring" aria-hidden="true" />
          <svg
            class="site-intro__mark-svg"
            viewBox="0 0 80 80"
            fill="none"
            aria-hidden="true"
          >
            <!-- Shuttlecock: flared feather skirt, binding and rounded cork. -->
            <!-- Shuttlecock: flared feather skirt, binding and rounded cork. -->
            <g stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">
              <path d="M18 15 Q40 7 62 15 L49 46 H31 Z" />
              <path d="M29 12 35 46 M40 10 V46 M51 12 45 46" opacity="0.8" />
              <path d="M24 31 Q40 26 56 31 M28 39 Q40 36 52 39" opacity="0.65" />
              <path d="M31 46 H49 V52 H31 Z" fill="currentColor" fill-opacity="0.2" />
              <path d="M31 52 H49 V59 A9 9 0 0 1 31 59 Z" fill="currentColor" fill-opacity="0.15" />
            </g>
          </svg>
        </div>

        <!-- Wordmark -->
        <h1 class="site-intro__word" aria-label="JBadminton">
          <span
            v-for="(ch, i) in letters"
            :key="`${ch}-${i}`"
            class="site-intro__letter"
            :class="{ 'is-accent': i === 0 }"
            :style="{ '--intro-letter-delay': `${0.92 + i * 0.055}s` }"
          >{{ ch }}</span>
        </h1>

        <motion.p
          class="site-intro__tag"
          :initial="reducedMotion ? false : { opacity: 0, y: 12 }"
          :animate="{ opacity: 1, y: 0 }"
          :transition="{ duration: 0.5, delay: 1.15, ease: [0.22, 1, 0.36, 1] }"
        >
          Đặt sân · Trang bị · Hà Nội
        </motion.p>

        <motion.div
          class="site-intro__rule"
          aria-hidden="true"
          :initial="reducedMotion ? false : { scaleX: 0, opacity: 0 }"
          :animate="{ scaleX: 1, opacity: 1 }"
          :transition="{ duration: 0.7, delay: 1.35, ease: [0.22, 1, 0.36, 1] }"
        />
      </div>

      <button type="button" class="site-intro__skip" @click="skip">
        Bỏ qua
      </button>
    </motion.div>
  </AnimatePresence>
</template>
