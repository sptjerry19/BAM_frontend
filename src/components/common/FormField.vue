<script setup>
defineProps({
  label: { type: String, default: '' },
  modelValue: { type: [String, Number, Boolean], default: '' },
  type: { type: String, default: 'text' },
  placeholder: { type: String, default: '' },
  options: { type: Array, default: () => [] },
  min: { type: [Number, String], default: undefined },
  max: { type: [Number, String], default: undefined },
  step: { type: [Number, String], default: undefined },
})

const emit = defineEmits(['update:modelValue'])
function formatVnd(value) {
  if (value === null || value === undefined || value === '') return ''
  return String(Math.max(0, Math.trunc(Number(value) || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}
function updateVnd(event) {
  const input = event.target
  const before = input.value.slice(0, input.selectionStart).replace(/\D/g, '').length
  const digits = input.value.replace(/\D/g, '')
  const value = digits === '' ? null : Number(digits)
  if (value !== null && !Number.isSafeInteger(value)) {
    input.value = formatVnd(input.dataset.lastValue || '')
    return
  }
  const formatted = formatVnd(value)
  input.value = formatted
  input.dataset.lastValue = value ?? ''
  let caret = 0, seen = 0
  while (caret < formatted.length && seen < before) {
    if (/\d/.test(formatted[caret])) seen++
    caret++
  }
  input.setSelectionRange(caret, caret)
  emit('update:modelValue', value)
}
</script>

<template>
  <div class="space-y-1.5">
    <label
      v-if="label"
      class="block uppercase tracking-wider font-semibold"
      style="font-size: 11px; color: #64748b"
    >
      {{ label }}
    </label>
    <select
      v-if="type === 'select'"
      class="input-field w-full rounded-xl px-4 py-2.5 text-sm"
      :value="modelValue"
      @change="$emit('update:modelValue', $event.target.value)"
    >
      <option v-for="opt in options" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
    </select>
    <textarea
      v-else-if="type === 'textarea'"
      class="input-field w-full rounded-xl px-4 py-2.5 text-sm min-h-[80px] resize-none"
      :placeholder="placeholder"
      :value="modelValue"
      @input="$emit('update:modelValue', $event.target.value)"
    />
    <input
      v-else-if="type === 'currency'"
      class="input-field w-full rounded-xl px-4 py-2.5 text-sm"
      type="text" inputmode="numeric" autocomplete="off"
      :placeholder="placeholder" :value="formatVnd(modelValue)" :data-last-value="modelValue"
      @input="updateVnd"
    />
    <input
      v-else
      class="input-field w-full rounded-xl px-4 py-2.5 text-sm"
      :type="type"
      :placeholder="placeholder"
      :min="min"
      :max="max"
      :step="step"
      :value="modelValue"
      @input="$emit('update:modelValue', type === 'number' ? Number($event.target.value) : $event.target.value)"
    />
  </div>
</template>
