<script setup>
import { computed } from 'vue'
import { formatCurrency } from '../../utils/labels'

const props = defineProps({
  modelValue: { type: Object, required: true },
})
const emit = defineEmits(['update:modelValue', 'apply', 'reset'])

const sorts = [
  { value: '', label: 'Mặc định' },
  { value: 'price_asc', label: 'Giá tăng dần' },
  { value: 'price_desc', label: 'Giá giảm dần' },
  { value: 'hot', label: 'Độ hot' },
  { value: 'bestselling', label: 'Bán chạy' },
]

function set(key, value) {
  emit('update:modelValue', { ...props.modelValue, [key]: value })
}

const rangeMax = 5_000_000
const rangeStep = 10_000
const clampPrice = (value, fallback) => {
  if (value === '') return fallback
  const number = Number(value)
  return Number.isFinite(number) ? Math.max(0, Math.min(rangeMax, number)) : fallback
}
const low = computed(() => Math.min(clampPrice(props.modelValue.min, 0), clampPrice(props.modelValue.max, rangeMax)))
const high = computed(() => Math.max(low.value, clampPrice(props.modelValue.max, rangeMax)))
const trackStyle = computed(() => ({
  left: `${100 * low.value / rangeMax}%`,
  right: `${100 * (rangeMax - high.value) / rangeMax}%`,
}))

function setRange(handle, event) {
  const next = clampPrice(event.target.value, handle === 'min' ? low.value : high.value)
  const min = handle === 'min' ? Math.min(next, high.value) : low.value
  const max = handle === 'max' ? Math.max(next, low.value) : high.value
  event.target.value = String(handle === 'min' ? min : max)
  emit('update:modelValue', {
    ...props.modelValue,
    min,
    max,
  })
}
</script>

<template>
  <form class="shop-filter-controls" @submit.prevent="$emit('apply', { ...modelValue, min: low, max: high })">
    <div class="plp__filter-block">
      <h2>Khoảng giá</h2>
      <div class="price-range-labels">
        <span>{{ formatCurrency(low) }}</span>
        <span>{{ formatCurrency(high) }}</span>
      </div>
      <div class="price-range" role="group" aria-label="Khoảng giá từ 0 đến 5 triệu đồng">
        <div class="price-range-track" aria-hidden="true">
          <span :style="trackStyle" />
        </div>
        <input class="price-range-input price-range-low" :class="{ 'is-raised': low >= rangeMax / 2 }" type="range" min="0" :max="rangeMax" :step="rangeStep" :value="low" aria-label="Giá tối thiểu" :aria-valuetext="formatCurrency(low)" @input="setRange('min', $event)" />
        <input class="price-range-input price-range-high" type="range" min="0" :max="rangeMax" :step="rangeStep" :value="high" aria-label="Giá tối đa" :aria-valuetext="formatCurrency(high)" @input="setRange('max', $event)" />
      </div>
      <div class="price-range-limits" aria-hidden="true"><span>0 ₫</span><span>5 triệu ₫</span></div>
    </div>
    <div class="plp__filter-block">
      <h2>Sản phẩm</h2>
      <button type="button" class="plp__filter-opt" :class="{ 'is-active': modelValue.hot }" :aria-pressed="modelValue.hot" @click="set('hot', !modelValue.hot)">
        <span class="plp__check" aria-hidden="true" /> Sản phẩm hot
      </button>
      <button type="button" class="plp__filter-opt" :class="{ 'is-active': modelValue.sale }" :aria-pressed="modelValue.sale" @click="set('sale', !modelValue.sale)">
        <span class="plp__check" aria-hidden="true" /> Khuyến mãi
      </button>
    </div>
    <div class="plp__filter-block">
      <h2>Sắp xếp</h2>
      <button v-for="option in sorts" :key="option.value" type="button" class="plp__filter-opt" :class="{ 'is-active': modelValue.sort === option.value }" :aria-pressed="modelValue.sort === option.value" @click="set('sort', option.value)">
        <span class="plp__check" aria-hidden="true" /> {{ option.label }}
      </button>
    </div>
    <div class="filter-actions">
      <button type="submit" class="btn-primary px-4 py-2.5 text-sm">Áp dụng</button>
      <button type="button" class="btn-text text-sm" @click="$emit('reset')">Xóa bộ lọc</button>
    </div>
  </form>
</template>

<style scoped>
.shop-filter-controls { display: grid; gap: 16px; margin-top: 16px; }
.plp__filter-block { border-top: 1px solid var(--line); padding-top: 16px; }
.price-range-labels, .price-range-limits { display: flex; justify-content: space-between; gap: 6px; font-size: 12px; }
.price-range-labels { color: var(--text); font-weight: 600; }
.price-range-limits { color: var(--text-3); }
.price-range { position: relative; height: 36px; margin: 4px 0; }
.price-range-track { position: absolute; left: 11px; right: 11px; top: 50%; height: 4px; transform: translateY(-50%); background: var(--line-2); border-radius: var(--r-pill); }
.price-range-track span { position: absolute; height: 100%; background: var(--text); border-radius: inherit; }
.price-range-input { position: absolute; inset: 0; width: 100%; min-width: 0; height: 100%; appearance: none; -webkit-appearance: none; background: transparent; margin: 0; pointer-events: none; outline: none; touch-action: none; }
.price-range-low { z-index: 2; }
.price-range-high { z-index: 3; }
.price-range-low.is-raised { z-index: 4; }
.price-range-input:focus-visible { z-index: 5; }
.price-range-input::-webkit-slider-runnable-track { background: transparent; height: 4px; }
.price-range-input::-webkit-slider-thumb { appearance: none; -webkit-appearance: none; width: 22px; height: 22px; border-radius: 50%; margin-top: -9px; background: var(--bg); border: 2px solid var(--text); box-shadow: 0 0 0 1px var(--bg); pointer-events: auto; cursor: ew-resize; }
.price-range-input::-moz-range-track { background: transparent; height: 4px; }
.price-range-input::-moz-range-thumb { width: 18px; height: 18px; border-radius: 50%; background: var(--bg); border: 2px solid var(--text); pointer-events: auto; cursor: ew-resize; }
.price-range-input:focus-visible::-webkit-slider-thumb { outline: 2px solid var(--text); outline-offset: 3px; }
.price-range-input:focus-visible::-moz-range-thumb { outline: 2px solid var(--text); outline-offset: 3px; }
.filter-actions { display: grid; gap: 10px; justify-items: stretch; }
</style>
