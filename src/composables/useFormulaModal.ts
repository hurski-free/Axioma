/**
 * Global state for the expanded multi-line formula editor modal.
 */

import { ref } from 'vue';
import type { CompletionItem } from '../components/FormulaInput.vue';

const isOpen = ref(false);
const title = ref('Edit Formula');
const draft = ref('');
const suggestions = ref<Array<CompletionItem>>([]);
const isReadOnly = ref(false);

let onApplyCallback: ((nextValue: string) => void) | null = null;

export function useFormulaModal() {
  function openModal(options: {
    title?: string;
    value: string;
    suggestions: Array<CompletionItem>;
    readOnly?: boolean;
    onApply: (nextValue: string) => void;
  }): void {
    title.value = options.title ?? 'Formula Editor';
    draft.value = options.value;
    suggestions.value = options.suggestions;
    isReadOnly.value = Boolean(options.readOnly);
    onApplyCallback = options.onApply;
    isOpen.value = true;
  }

  function applyAndClose(): void {
    if (!isReadOnly.value && onApplyCallback) {
      // Collapse newlines into clean spaces so single-line inputs stay tidy
      const cleaned = draft.value.replace(/\s+/g, ' ').trim();
      onApplyCallback(cleaned);
    }
    closeModal();
  }

  function closeModal(): void {
    isOpen.value = false;
    onApplyCallback = null;
  }

  return {
    isOpen,
    title,
    draft,
    suggestions,
    isReadOnly,
    openModal,
    applyAndClose,
    closeModal,
  };
}
