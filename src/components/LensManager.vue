<script setup lang="ts">
import { ref, watch } from 'vue';
import { useConfirm } from '../composables/useConfirm';

const props = defineProps<{
  lensNames: Array<string>;
  locked: boolean;
}>();

const emit = defineEmits<{
  addLens: [name: string];
  renameLens: [oldName: string, newName: string];
  removeLens: [name: string];
}>();

const { ask } = useConfirm();

// Local input drafts keyed by index so typing never jumps or drops keystrokes
const drafts = ref<Array<string>>([...props.lensNames]);

watch(
  () => props.lensNames,
  (next) => {
    drafts.value = [...next];
  },
  { deep: true }
);

function getLensNameError(idx: number): string | null {
  const val = (drafts.value[idx] ?? '').trim();
  if (!val) return 'Lens name cannot be empty';
  if (drafts.value.some((other, i) => i !== idx && other.trim() === val)) {
    return `Lens "${val}" already exists`;
  }
  return null;
}

function handleAdd(): void {
  let idx = props.lensNames.length;
  let candidate = 'Lens_' + idx;
  while (props.lensNames.includes(candidate)) {
    idx++;
    candidate = 'Lens_' + idx;
  }
  emit('addLens', candidate);
}

function handleInput(idx: number): void {
  const oldName = props.lensNames[idx];
  const trimmed = (drafts.value[idx] ?? '').trim();
  if (!oldName || oldName === 'Default') return;

  if (!getLensNameError(idx) && trimmed !== oldName) {
    emit('renameLens', oldName, trimmed);
  }
}

function handleBlur(idx: number): void {
  const validName = props.lensNames[idx];
  if (!validName) return;

  if (getLensNameError(idx)) {
    drafts.value[idx] = validName;
  } else {
    drafts.value[idx] = validName;
  }
}

async function handleRemove(name: string): Promise<void> {
  if (name === 'Default') return;
  const ok = await ask({
    title: 'Delete Scientific Lens',
    message: `Remove lens "${name}" from the simulation and all artifacts?`,
  });
  if (ok) {
    emit('removeLens', name);
  }
}
</script>

<template>
  <section class="panel-section" data-tour="lenses-panel">
    <div class="section-header">
      <span class="section-title">Scientific Lenses ({{ lensNames.length }})</span>
      <button type="button" class="btn tiny" :disabled="locked" @click="handleAdd">
        + Lens
      </button>
    </div>

    <div class="lens-list">
      <div v-for="(name, idx) in lensNames" :key="idx" class="lens-chip">
        <span v-if="name === 'Default'" class="default-name">Default</span>
        <input
          v-else
          v-model="drafts[idx]"
          class="input-lens"
          :class="{ 'input-error': Boolean(getLensNameError(idx)) }"
          :title="getLensNameError(idx) || 'Unique lens name'"
          :disabled="locked"
          @input="handleInput(idx)"
          @blur="handleBlur(idx)"
        />
        <button
          v-if="name !== 'Default'"
          type="button"
          class="btn-del"
          :disabled="locked"
          title="Delete lens"
          @click="handleRemove(name)"
        >
          ×
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.panel-section {
  background: #131824;
  border: 1px solid #1e293b;
  border-radius: 6px;
  padding: 10px;
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.section-title {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: #94a3b8;
  font-weight: bold;
}

.lens-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.lens-chip {
  display: flex;
  align-items: center;
  gap: 4px;
  background: #0f131c;
  border: 1px solid #334155;
  border-radius: 4px;
  padding: 3px 6px;
}

.default-name {
  font-size: 12px;
  color: #38bdf8;
  font-weight: bold;
  padding: 1px 4px;
}

.input-lens {
  width: 110px;
  background: transparent;
  border: 1px solid transparent;
  color: #e2e8f0;
  font-family: inherit;
  font-size: 12px;
  padding: 1px 4px;
  border-radius: 3px;
}

.input-lens:not(:disabled):focus {
  background: #090b10;
  border-color: #38bdf8;
}

.input-lens.input-error {
  border-color: #ef4444 !important;
  background: rgba(220, 38, 38, 0.15) !important;
  color: #fca5a5 !important;
}

.input-lens:disabled {
  opacity: 0.65;
}

.btn-del {
  background: transparent;
  border: none;
  color: #f87171;
  font-size: 13px;
  cursor: pointer;
  padding: 0 3px;
  line-height: 1;
}

.btn-del:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
</style>
