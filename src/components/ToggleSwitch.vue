<script setup lang="ts">
defineProps<{
  modelValue: boolean;
  disabled?: boolean;
  title?: string;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
}>();
</script>

<template>
  <label class="toggle" :class="{ disabled }" :title="title">
    <input
      type="checkbox"
      :checked="modelValue"
      :disabled="disabled"
      @change="emit('update:modelValue', ($event.target as HTMLInputElement).checked)"
    />
    <span class="track">
      <span class="thumb"></span>
    </span>
  </label>
</template>

<style scoped>
.toggle {
  position: relative;
  display: inline-flex;
  align-items: center;
  cursor: pointer;
  flex-shrink: 0;
}

.toggle.disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.toggle input {
  position: absolute;
  opacity: 0;
  width: 0;
  height: 0;
}

.track {
  width: 30px;
  height: 16px;
  background: #1e293b;
  border: 1px solid #334155;
  border-radius: 999px;
  position: relative;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.thumb {
  position: absolute;
  top: 1px;
  left: 1px;
  width: 12px;
  height: 12px;
  background: #64748b;
  border-radius: 50%;
  transition: transform 0.15s ease, background 0.15s ease;
}

input:checked + .track {
  background: rgba(14, 165, 233, 0.25);
  border-color: #0284c7;
}

input:checked + .track .thumb {
  transform: translateX(14px);
  background: #38bdf8;
}
</style>
