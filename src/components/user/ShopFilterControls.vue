<script setup>
import { computed } from 'vue'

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

const validPrice = value => value === '' || (Number.isInteger(Number(value)) && Number(value) >= 0 && Number(value) <= 2147483647)
const valid = computed(() => {
  const { min, max } = props.modelValue
  return validPrice(min) && validPrice(max) && (min === '' || max === '' || Number(min) <= Number(max))
})
</script>

<template>
  <form class="shop-filter-controls" @submit.prevent="valid && $emit('apply')">
    <div class="plp__filter-block">
      <h2>Khoảng giá</h2>
      <div class="price-inputs">
        <label>
          <span>Giá từ (₫)</span>
          <input class="input-field w-full rounded-xl px-3 py-2 text-sm" type="number" min="0" max="2147483647" step="1" placeholder="Tối thiểu" :value="modelValue.min" @input="set('min', $event.target.value)" />
        </label>
        <label>
          <span>Đến (₫)</span>
          <input class="input-field w-full rounded-xl px-3 py-2 text-sm" type="number" min="0" max="2147483647" step="1" placeholder="Tối đa" :value="modelValue.max" @input="set('max', $event.target.value)" />
        </label>
      </div>
      <p v-if="!valid" class="price-error" role="alert">Giá phải là số nguyên không âm; giá từ không được lớn hơn giá đến.</p>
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
      <button type="submit" class="btn-primary px-4 py-2.5 text-sm" :disabled="!valid">Áp dụng</button>
      <button type="button" class="btn-text text-sm" @click="$emit('reset')">Xóa bộ lọc</button>
    </div>
  </form>
</template>

<style scoped>
.shop-filter-controls { display: grid; gap: 16px; margin-top: 16px; }
.plp__filter-block { border-top: 1px solid var(--line); padding-top: 16px; }
.price-inputs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.price-inputs label { min-width: 0; font-size: 12px; color: var(--text-2); }
.price-inputs label span { display: block; margin-bottom: 6px; }
.price-inputs input { min-width: 0; }
.price-error { color: var(--text-2); font-size: 12px; margin-top: 8px; }
.filter-actions { display: grid; gap: 10px; justify-items: stretch; }
</style>
