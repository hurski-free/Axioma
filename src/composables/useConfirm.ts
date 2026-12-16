/**
 * Global promise-based confirmation dialog state.
 */

import { ref } from 'vue';

interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
}

const isOpen = ref(false);
const title = ref('');
const message = ref('');
const confirmText = ref('Delete');
const cancelText = ref('Cancel');

let resolver: ((value: boolean) => void) | null = null;

export function useConfirm() {
  function ask(options: ConfirmOptions): Promise<boolean> {
    title.value = options.title;
    message.value = options.message;
    confirmText.value = options.confirmText ?? 'Delete';
    cancelText.value = options.cancelText ?? 'Cancel';
    isOpen.value = true;

    return new Promise<boolean>((resolve) => {
      resolver = resolve;
    });
  }

  function resolveConfirm(result: boolean): void {
    isOpen.value = false;
    if (resolver) {
      resolver(result);
      resolver = null;
    }
  }

  return {
    isOpen,
    title,
    message,
    confirmText,
    cancelText,
    ask,
    resolveConfirm,
  };
}
