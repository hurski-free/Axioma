<script setup lang="ts">
import { ref } from 'vue';

import { useConfirm } from '../composables/useConfirm';

import type { MacroDef } from '../core/types';

const props = defineProps<{
  macros: MacroDef[];
  locked: boolean;
  canAdd?: boolean;
  lockedNames?: string[];
}>();

const { ask } = useConfirm();
const lastValidNames = ref<Record<number, string>>({});

function addMacro(): void {
  let index = props.macros.length + 1;
  let candidate = 'macro_' + index;
  while (props.macros.some((m) => m.name === candidate)) {
    index++;
    candidate = 'macro_' + index;
  }
  props.macros.push({ name: candidate, args: [], expr: '' });
}

function getMacroNameError(idx: number): string | null {
  const m = props.macros[idx];
  if (!m) return null;
  const trimmed = m.name.trim();
  if (!trimmed) return 'Macro name cannot be empty';
  if (props.macros.some((other, i) => i !== idx && other.name.trim() === trimmed)) {
    return `Macro "${trimmed}" already exists`;
  }
  return null;
}

function handleNameFocus(idx: number): void {
  const m = props.macros[idx];
  if (m && !getMacroNameError(idx)) {
    lastValidNames.value[idx] = m.name;
  }
}

function handleNameInput(idx: number): void {
  const m = props.macros[idx];
  if (m && !getMacroNameError(idx)) {
    lastValidNames.value[idx] = m.name;
  }
}

function handleNameBlur(idx: number): void {
  const m = props.macros[idx];
  if (!m) return;
  m.name = m.name.trim();
  if (getMacroNameError(idx) && lastValidNames.value[idx]) {
    m.name = lastValidNames.value[idx];
  }
}

function isMacroLocked(macro: MacroDef): boolean {
  if (props.locked) return true;
  return props.lockedNames?.includes(macro.name) ?? false;
}

async function removeMacro(idx: number): Promise<void> {
  const macro = props.macros[idx];
  if (!macro) return;

  const ok = await ask({
    title: 'Delete Macro',
    message: `Are you sure you want to delete macro "${macro.name}"?`,
  });
  if (ok) {
    props.macros.splice(idx, 1);
  }
}

function updateArgs(macro: MacroDef, raw: string): void {
  macro.args = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}
</script>

<template>
  <section class="panel-section" data-tour="macros-panel">
    <div class="section-header">
      <span class="section-title">Pure Macros (f(args) = expr)</span>
      <button class="btn tiny" :disabled="locked || canAdd === false" @click="addMacro">+ Macro</button>
    </div>

    <div v-if="macros.length === 0" class="empty-hint">No macros defined.</div>

    <div v-for="(macro, idx) in macros" :key="idx" class="macro-row">
      <input v-model="macro.name" class="input-name" :class="{ 'input-error': Boolean(getMacroNameError(idx)) }"
        :title="getMacroNameError(idx) || 'Unique macro name'" placeholder="name" :disabled="isMacroLocked(macro)"
        @focus="handleNameFocus(idx)" @input="handleNameInput(idx)" @blur="handleNameBlur(idx)" />

      <span>(</span>
      <input :value="macro.args.join(', ')" class="input-args" placeholder="a, b" title="Comma-separated arguments"
        :disabled="isMacroLocked(macro)" @input="updateArgs(macro, ($event.target as HTMLInputElement).value)" />
      <span>) =</span>
      <input v-model="macro.expr" class="input-expr" placeholder="a * b" title="Pure arithmetic body (+, -, *, /)"
        :disabled="isMacroLocked(macro)" />
      <button class="btn tiny danger" :disabled="isMacroLocked(macro)" title="Delete macro" @click="removeMacro(idx)">
        ×
      </button>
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

.empty-hint {
  font-size: 11px;
  color: #475569;
}

.macro-row {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 6px;
  font-size: 11px;
}

.input-name {
  width: 72px;
  background: #090b10;
  border: 1px solid #334155;
  color: #38bdf8;
  padding: 3px 5px;
  border-radius: 3px;
  font-family: inherit;
  font-size: 11px;
}

.input-args {
  width: 64px;
  background: #090b10;
  border: 1px solid #334155;
  color: #cbd5e1;
  padding: 3px 5px;
  border-radius: 3px;
  font-family: inherit;
  font-size: 11px;
}

.input-expr {
  flex: 1;
  min-width: 0;
  background: #090b10;
  border: 1px solid #334155;
  color: #34d399;
  padding: 3px 5px;
  border-radius: 3px;
  font-family: inherit;
  font-size: 11px;
}

.input-error {
  border-color: #ef4444 !important;
  background: rgba(220, 38, 38, 0.15) !important;
  color: #fca5a5 !important;
}

.input-name:disabled,
.input-args:disabled,
.input-expr:disabled {
  opacity: 0.65;
  color: #94a3b8;
}

.danger {
  color: #f87171;
  border-color: #7f1d1d;
}
</style>
