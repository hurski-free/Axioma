<script setup lang="ts">
import { computed, ref } from 'vue';

import { useFormulaModal } from '../composables/useFormulaModal';

import { parseExpr } from '../core/parser';

export interface CompletionItem {
  label: string;
  insertText: string;
  kind: 'param' | 'block' | 'macro' | 'field';
  detail?: string;
}

const props = defineProps<{
  modelValue?: string;
  suggestions: Array<CompletionItem>;
  placeholder?: string;
  title?: string;
  disabled?: boolean;
}>();

const { openModal } = useFormulaModal();

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();

const inputRef = ref<HTMLInputElement | null>(null);
const isOpen = ref(false);
const selectedIndex = ref(0);
const currentWord = ref('');
const wordStart = ref(0);
const wordEnd = ref(0);

const filtered = computed(() => {
  const query = currentWord.value.toLowerCase();
  if (!query) return props.suggestions.slice(0, 12);
  return props.suggestions
    .filter((item) => item.label.toLowerCase().includes(query))
    .slice(0, 12);
});

const hasSyntaxError = computed(() => {
  const val = (props.modelValue ?? '').trim();
  if (!val) return false;
  try {
    parseExpr(val);
    return false;
  } catch {
    return true;
  }
});

function updateWordUnderCursor(): void {
  const el = inputRef.value;
  if (!el) return;

  const pos = el.selectionStart ?? 0;
  const text = el.value;

  let start = pos;
  while (start > 0 && /[a-zA-Z0-9_.]/.test(text[start - 1])) {
    start--;
  }

  let end = pos;
  while (end < text.length && /[a-zA-Z0-9_.]/.test(text[end])) {
    end++;
  }

  wordStart.value = start;
  wordEnd.value = end;
  currentWord.value = text.slice(start, pos);
}

function handleInput(e: Event): void {
  const val = (e.target as HTMLInputElement).value;
  emit('update:modelValue', val);
  updateWordUnderCursor();
  selectedIndex.value = 0;
  isOpen.value = currentWord.value.length > 0 && filtered.value.length > 0;
}

function applySuggestion(item: CompletionItem): void {
  const el = inputRef.value;
  if (!el) return;

  const text = props.modelValue ?? '';
  const before = text.slice(0, wordStart.value);
  const after = text.slice(wordEnd.value);
  const nextValue = before + item.insertText + after;

  emit('update:modelValue', nextValue);
  isOpen.value = false;

  requestAnimationFrame(() => {
    if (!inputRef.value) return;
    inputRef.value.focus();
    // If macro call ends with "()", place cursor inside parentheses
    const offset = item.insertText.endsWith('()') ? -1 : 0;
    const cursorPos = before.length + item.insertText.length + offset;
    inputRef.value.setSelectionRange(cursorPos, cursorPos);
  });
}

function handleKeyDown(e: KeyboardEvent): void {
  if (e.ctrlKey && e.code === 'Space') {
    e.preventDefault();
    updateWordUnderCursor();
    selectedIndex.value = 0;
    isOpen.value = filtered.value.length > 0;
    return;
  }

  if (!isOpen.value || filtered.value.length === 0) return;

  if (e.key === 'ArrowDown') {
    e.preventDefault();
    selectedIndex.value = (selectedIndex.value + 1) % filtered.value.length;
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    selectedIndex.value =
      (selectedIndex.value - 1 + filtered.value.length) % filtered.value.length;
  } else if (e.key === 'Enter' || e.key === 'Tab') {
    e.preventDefault();
    applySuggestion(filtered.value[selectedIndex.value]);
  } else if (e.key === 'Escape') {
    e.preventDefault();
    isOpen.value = false;
  }
}

function handleBlur(): void {
  // Delay closing so mousedown on popup item fires first
  setTimeout(() => {
    isOpen.value = false;
  }, 150);
}

function handleExpand(): void {
  openModal({
    title: props.title ?? 'Formula Editor',
    value: props.modelValue ?? '',
    suggestions: props.suggestions,
    readOnly: props.disabled,
    onApply: (nextValue) => emit('update:modelValue', nextValue),
  });
}
</script>

<template>
  <div class="formula-wrap">
    <input
      ref="inputRef"
      :value="modelValue ?? ''"
      class="formula-input"
      :class="{ invalid: hasSyntaxError }"
      :placeholder="placeholder"
      :disabled="disabled"
      autocomplete="off"
      spellcheck="false"
      @input="handleInput"
      @keydown="handleKeyDown"
      @blur="handleBlur"
    />
    <button
      type="button"
      class="expand-btn"
      title="Expand formula editor"
      @click="handleExpand"
    >
      ⤢
    </button>


    <ul v-if="isOpen && !disabled && filtered.length > 0" class="ac-popup">
      <li
        v-for="(item, idx) in filtered"
        :key="item.label + item.kind"
        class="ac-item"
        :class="{ active: idx === selectedIndex }"
        @mousedown.prevent="applySuggestion(item)"
      >
        <span class="ac-badge" :class="item.kind">{{ item.kind[0].toUpperCase() }}</span>
        <span class="ac-label">{{ item.label }}</span>
        <span v-if="item.detail" class="ac-detail">{{ item.detail }}</span>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.formula-wrap {
  position: relative;
  flex: 1;
  min-width: 0;
  display: flex;
}

.formula-input {
  width: 100%;
  background: #090b10;
  border: 1px solid #334155;
  color: #34d399;
  padding: 5px 26px 5px 8px;
  border-radius: 4px;
  font-family: inherit;
  font-size: 13px;
}

.formula-input.invalid {
  border-color: #f59e0b;
  color: #fcd34d;
}

.expand-btn {
  position: absolute;
  right: 4px;
  top: 50%;
  transform: translateY(-50%);
  background: transparent;
  border: none;
  color: #64748b;
  font-size: 12px;
  cursor: pointer;
  padding: 2px 4px;
  line-height: 1;
}

.expand-btn:hover {
  color: #38bdf8;
}

.formula-input:focus {
  outline: none;
  border-color: #38bdf8;
}

.formula-input:disabled {
  opacity: 0.65;
  color: #94a3b8;
}

.ac-popup {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  min-width: 220px;
  max-width: 340px;
  background: #151b28;
  border: 1px solid #38bdf8;
  border-radius: 6px;
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.75);
  list-style: none;
  z-index: 80;
  overflow: hidden;
}

.ac-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  font-size: 12px;
  cursor: pointer;
  color: #e2e8f0;
}

.ac-item.active {
  background: #0284c7;
  color: #ffffff;
}

.ac-badge {
  font-size: 10px;
  font-weight: bold;
  padding: 1px 5px;
  border-radius: 3px;
  background: #1e293b;
}

.ac-badge.param { color: #38bdf8; }
.ac-badge.block { color: #c084fc; }
.ac-badge.macro { color: #fbbf24; }
.ac-badge.field { color: #a78bfa; }

.ac-detail {
  margin-left: auto;
  font-size: 11px;
  color: #94a3b8;
}

.ac-item.active .ac-detail {
  color: #e0f2fe;
}
</style>
