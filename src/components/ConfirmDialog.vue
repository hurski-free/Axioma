<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue';
import { useConfirm } from '../composables/useConfirm';

const { isOpen, title, message, confirmText, cancelText, resolveConfirm } = useConfirm();

function onKeyDown(e: KeyboardEvent): void {
  if (!isOpen.value) return;
  if (e.key === 'Escape') {
    resolveConfirm(false);
  } else if (e.key === 'Enter') {
    resolveConfirm(true);
  }
}

onMounted(() => window.addEventListener('keydown', onKeyDown));
onUnmounted(() => window.removeEventListener('keydown', onKeyDown));
</script>

<template>
  <Teleport to="body">
    <div v-if="isOpen" class="dialog-backdrop" @click.self="resolveConfirm(false)">
      <div class="dialog-box">
        <h3 class="dialog-title">{{ title }}</h3>
        <p class="dialog-msg">{{ message }}</p>
        <div class="dialog-actions">
          <button type="button" class="btn" @click="resolveConfirm(false)">
            {{ cancelText }}
          </button>
          <button type="button" class="btn danger-solid" @click="resolveConfirm(true)">
            {{ confirmText }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.dialog-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(5, 7, 12, 0.78);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
}

.dialog-box {
  width: 380px;
  max-width: 90vw;
  background: #0f131c;
  border: 1px solid #334155;
  border-radius: 8px;
  padding: 18px;
  box-shadow: 0 20px 40px rgba(0, 0, 0, 0.6);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.dialog-title {
  font-size: 14px;
  color: #f87171;
  letter-spacing: 0.5px;
}

.dialog-msg {
  font-size: 12px;
  color: #cbd5e1;
  line-height: 1.5;
}

.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 4px;
}

.danger-solid {
  background: #dc2626;
  border-color: #ef4444;
  color: #ffffff;
  font-weight: bold;
}

.danger-solid:hover {
  background: #b91c1c;
}
</style>
