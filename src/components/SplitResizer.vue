<script setup lang="ts">
import { onUnmounted, ref } from 'vue';

const props = defineProps<{
  collapsed: boolean;
}>();

const emit = defineEmits<{
  resize: [clientX: number];
  toggleCollapse: [];
}>();

const isDragging = ref(false);

function onMouseDown(e: MouseEvent): void {
  if (props.collapsed) return;
  e.preventDefault();
  isDragging.value = true;
  document.body.style.cursor = 'col-resize';
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);
}

function onMouseMove(e: MouseEvent): void {
  if (!isDragging.value) return;
  emit('resize', e.clientX);
}

function onMouseUp(): void {
  isDragging.value = false;
  document.body.style.cursor = '';
  window.removeEventListener('mousemove', onMouseMove);
  window.removeEventListener('mouseup', onMouseUp);
}

onUnmounted(() => {
  window.removeEventListener('mousemove', onMouseMove);
  window.removeEventListener('mouseup', onMouseUp);
});
</script>

<template>
  <div
    class="resizer"
    :class="{ dragging: isDragging, collapsed }"
    @mousedown="onMouseDown"
  >
    <button
      type="button"
      class="collapse-btn"
      :title="collapsed ? 'Expand Editor' : 'Collapse Editor'"
      @mousedown.stop
      @click="emit('toggleCollapse')"
    >
      {{ collapsed ? '▶' : '◀' }}
    </button>
  </div>
</template>

<style scoped>
.resizer {
  width: 6px;
  background: #1e293b;
  position: relative;
  cursor: col-resize;
  flex-shrink: 0;
  transition: background 0.15s ease;
  z-index: 30;
}

.resizer.collapsed {
  cursor: default;
}

.resizer:hover:not(.collapsed),
.resizer.dragging {
  background: #38bdf8;
}

.collapse-btn {
  position: absolute;
  top: 50%;
  left: 6px;
  transform: translateY(-50%);
  width: 18px;
  height: 44px;
  background: #151b28;
  border: 1px solid #334155;
  border-left: none;
  border-radius: 0 6px 6px 0;
  color: #94a3b8;
  font-size: 10px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}

.collapse-btn:hover {
  background: #1e293b;
  color: #38bdf8;
}
</style>
