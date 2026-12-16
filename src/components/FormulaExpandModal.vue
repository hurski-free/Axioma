<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { useFormulaModal } from '../composables/useFormulaModal';
import type { CompletionItem } from './FormulaInput.vue';

const { isOpen, title, draft, suggestions, isReadOnly, applyAndClose, closeModal } =
  useFormulaModal();

const textareaRef = ref<HTMLTextAreaElement | null>(null);

function insertToken(item: CompletionItem): void {
  if (isReadOnly.value || !textareaRef.value) return;
  const el = textareaRef.value;
  const start = el.selectionStart ?? draft.value.length;
  const end = el.selectionEnd ?? draft.value.length;

  const before = draft.value.slice(0, start);
  const after = draft.value.slice(end);
  draft.value = before + item.insertText + after;

  requestAnimationFrame(() => {
    if (!textareaRef.value) return;
    textareaRef.value.focus();
    const offset = item.insertText.endsWith('()') ? -1 : 0;
    const pos = before.length + item.insertText.length + offset;
    textareaRef.value.setSelectionRange(pos, pos);
  });
}

function onKeyDown(e: KeyboardEvent): void {
  if (!isOpen.value) return;
  if (e.key === 'Escape') {
    closeModal();
  } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault();
    applyAndClose();
  }
}

onMounted(() => window.addEventListener('keydown', onKeyDown));
onUnmounted(() => window.removeEventListener('keydown', onKeyDown));
</script>

<template>
  <Teleport to="body">
    <div v-if="isOpen" class="modal-backdrop" @click.self="closeModal">
      <div class="editor-modal">
        <header class="modal-header">
          <h3>{{ title }}</h3>
          <button type="button" class="btn tiny danger" @click="closeModal">✕</button>
        </header>

        <!-- Clickable quick-insert chips for available parameters, blocks & macros -->
        <div v-if="suggestions.length > 0" class="chips-bar">
          <span class="chips-label">Available tokens:</span>
          <button
            v-for="item in suggestions"
            :key="item.label + item.kind"
            type="button"
            class="chip"
            :class="item.kind"
            :disabled="isReadOnly"
            @click="insertToken(item)"
          >
            {{ item.label }}
          </button>
        </div>

        <textarea
          ref="textareaRef"
          v-model="draft"
          class="big-textarea"
          :readonly="isReadOnly"
          placeholder="Write pure arithmetic formula (+, -, *, /)..."
          spellcheck="false"
        ></textarea>

        <footer class="modal-footer">
          <span class="shortcut-hint">Supports multi-line formatting · Ctrl+Enter to apply</span>
          <div class="footer-btns">
            <button type="button" class="btn" @click="closeModal">Cancel</button>
            <button
              v-if="!isReadOnly"
              type="button"
              class="btn primary"
              @click="applyAndClose"
            >
              Apply Formula
            </button>
          </div>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(5, 7, 12, 0.85);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 95;
}

.editor-modal {
  width: 780px;
  max-width: 94vw;
  background: #0f131c;
  border: 1px solid #38bdf8;
  border-radius: 8px;
  padding: 18px;
  box-shadow: 0 24px 48px rgba(0, 0, 0, 0.75);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.modal-header,
.modal-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.modal-header h3 {
  font-size: 15px;
  color: #38bdf8;
}

.chips-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  max-height: 90px;
  overflow-y: auto;
  padding: 6px;
  background: #090b10;
  border: 1px solid #1e293b;
  border-radius: 5px;
}

.chips-label {
  font-size: 11px;
  color: #64748b;
  margin-right: 4px;
}

.chip {
  background: #151b28;
  border: 1px solid #334155;
  border-radius: 4px;
  padding: 3px 7px;
  font-family: inherit;
  font-size: 12px;
  cursor: pointer;
}

.chip:hover:not(:disabled) {
  border-color: #38bdf8;
}

.chip.param { color: #38bdf8; }
.chip.block { color: #c084fc; }
.chip.macro { color: #fbbf24; }
.chip.field { color: #a78bfa; }

.big-textarea {
  width: 100%;
  min-height: 220px;
  background: #090b10;
  border: 1px solid #334155;
  border-radius: 6px;
  padding: 12px;
  color: #34d399;
  font-family: inherit;
  font-size: 15px;
  line-height: 1.5;
  resize: vertical;
}

.big-textarea:focus {
  outline: none;
  border-color: #38bdf8;
}

.shortcut-hint {
  font-size: 11px;
  color: #64748b;
}

.footer-btns {
  display: flex;
  gap: 8px;
}

.danger {
  color: #f87171;
  border-color: #7f1d1d;
}
</style>
