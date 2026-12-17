<script setup lang="ts">
import { ref } from 'vue';
import { useConfirm } from '../composables/useConfirm';
import type { BlockBlueprint, MacroDef } from '../core/types';
import FormulaInput, { type CompletionItem } from './FormulaInput.vue';

const props = defineProps<{
  blueprints: Array<BlockBlueprint>;
  macros: Array<MacroDef>;
  locked: boolean;
  canAdd?: boolean;
  lockedIds?: Array<string>;
}>();

const emit = defineEmits<{
  saveBlueprint: [bp: BlockBlueprint];
  exportBlueprint: [bp: BlockBlueprint];
}>();


const expandedIds = ref<Set<string>>(new Set());
const lastValidBpNames = ref<Record<string, string>>({});
const lastValidParamNames = ref<Record<string, string>>({});

const { ask } = useConfirm();

function toggleExpand(id: string): void {
  if (expandedIds.value.has(id)) {
    expandedIds.value.delete(id);
  } else {
    expandedIds.value.add(id);
  }
}

function addBlueprint(): void {
  let index = props.blueprints.length + 1;
  let candidate = `Block_${index}`;
  while (props.blueprints.some((b) => b.name === candidate)) {
    index++;
    candidate = `Block_${index}`;
  }
  const id = `bp_custom_${Date.now()}_${index}`;
  props.blueprints.push({
    id,
    name: candidate,
    params: [],
  });
  expandedIds.value.add(id);
}

async function removeBlueprint(idx: number): Promise<void> {
  const bp = props.blueprints[idx];
  if (!bp) return;

  const ok = await ask({
    title: 'Delete Blueprint',
    message: `Remove block blueprint "${bp.name}" from the current scene?`,
  });
  if (ok) {
    expandedIds.value.delete(bp.id);
    props.blueprints.splice(idx, 1);
  }
}

function addParam(bp: BlockBlueprint): void {
  let index = bp.params.length + 1;
  let candidate = `p${index}`;
  while (bp.params.some((p) => p.name === candidate)) {
    index++;
    candidate = `p${index}`;
  }
  bp.params.push({
    name: candidate,
    initial: 0,
    formula: candidate,
  });
}

function moveParam(bp: BlockBlueprint, pIdx: number, dir: -1 | 1): void {
  const target = pIdx + dir;
  if (target < 0 || target >= bp.params.length) return;
  const [item] = bp.params.splice(pIdx, 1);
  bp.params.splice(target, 0, item);
}

function isBpLocked(bp: BlockBlueprint): boolean {
  if (props.locked) return true;
  return props.lockedIds?.includes(bp.id) ?? false;
}

function removeParam(bp: BlockBlueprint, pIdx: number): void {
  bp.params.splice(pIdx, 1);
}

function getBlueprintSuggestions(bp: BlockBlueprint): Array<CompletionItem> {
  const items: Array<CompletionItem> = [];
  for (const p of bp.params) {
    items.push({
      label: p.name,
      insertText: p.name,
      kind: 'param',
      detail: `init: ${p.initial}`,
    });
  }
  for (const m of props.macros) {
    items.push({
      label: `${m.name}(${m.args.join(', ')})`,
      insertText: `${m.name}()`,
      kind: 'macro',
      detail: 'macro',
    });
  }
  return items;
}
function getBpNameError(bp: BlockBlueprint, idx: number): string | null {
  const trimmed = bp.name.trim();
  if (!trimmed) return 'Blueprint name cannot be empty';
  if (props.blueprints.some((b, i) => i !== idx && b.name.trim() === trimmed)) {
    return `Blueprint "${trimmed}" already exists`;
  }
  return null;
}

function handleBpNameFocus(bp: BlockBlueprint, idx: number): void {
  if (!getBpNameError(bp, idx)) {
    lastValidBpNames.value[bp.id] = bp.name;
  }
}

function handleBpNameInput(bp: BlockBlueprint, idx: number): void {
  if (!getBpNameError(bp, idx)) {
    lastValidBpNames.value[bp.id] = bp.name;
  }
}

function handleBpNameBlur(bp: BlockBlueprint, idx: number): void {
  bp.name = bp.name.trim();
  if (getBpNameError(bp, idx) && lastValidBpNames.value[bp.id]) {
    bp.name = lastValidBpNames.value[bp.id];
  }
}

function getParamNameError(bp: BlockBlueprint, pIdx: number): string | null {
  const current = bp.params[pIdx];
  if (!current) return null;
  const trimmed = current.name.trim();
  if (!trimmed) return 'Parameter name cannot be empty';
  if (bp.params.some((p, i) => i !== pIdx && p.name.trim() === trimmed)) {
    return `Parameter "${trimmed}" already exists in ${bp.name}`;
  }
  return null;
}

function handleParamNameFocus(bp: BlockBlueprint, pIdx: number): void {
  const current = bp.params[pIdx];
  if (current && !getParamNameError(bp, pIdx)) {
    lastValidParamNames.value[`${bp.id}_${pIdx}`] = current.name;
  }
}

function handleParamNameInput(bp: BlockBlueprint, pIdx: number): void {
  const current = bp.params[pIdx];
  if (current && !getParamNameError(bp, pIdx)) {
    lastValidParamNames.value[`${bp.id}_${pIdx}`] = current.name;
  }
}

function handleParamNameBlur(bp: BlockBlueprint, pIdx: number): void {
  const current = bp.params[pIdx];
  if (!current) return;
  current.name = current.name.trim();
  const key = `${bp.id}_${pIdx}`;
  if (getParamNameError(bp, pIdx) && lastValidParamNames.value[key]) {
    current.name = lastValidParamNames.value[key];
  }
}
</script>

<template>
  <section class="panel-section" data-tour="blueprints-panel">
    <div class="section-header">
      <span class="section-title">Block Blueprints (Stateful)</span>
      <button class="btn tiny" :disabled="locked || canAdd === false" @click="addBlueprint">+ Blueprint</button>
    </div>

    <div v-if="blueprints.length === 0" class="empty-hint">No block blueprints defined.</div>

    <div v-for="(bp, idx) in blueprints" :key="bp.id" class="bp-card">
      <div class="bp-header" @click="toggleExpand(bp.id)">
        <span class="caret">{{ expandedIds.has(bp.id) ? '▼' : '▶' }}</span>
        <input
          v-model="bp.name"
          class="input-name"
          :class="{ 'input-error': Boolean(getBpNameError(bp, idx)) }"
          :title="getBpNameError(bp, idx) || 'Unique blueprint name'"
          :disabled="isBpLocked(bp)"
          @click.stop
          @focus="handleBpNameFocus(bp, idx)"
          @input="handleBpNameInput(bp, idx)"
          @blur="handleBpNameBlur(bp, idx)"
        />

        <span class="ports-preview">{{ bp.params.length }} params</span>
        <button class="btn tiny" title="Save to Library" @click.stop="emit('saveBlueprint', bp)">
          Save
        </button>
        <button class="btn tiny" title="Copy Block JSON" @click.stop="emit('exportBlueprint', bp)">
          JSON
        </button>
        <button class="btn tiny danger" :disabled="isBpLocked(bp)" title="Delete blueprint" @click.stop="removeBlueprint(idx)">
          ×
        </button>
      </div>

      <div v-if="expandedIds.has(bp.id)" class="bp-body">
        <div class="row">
          <span class="label-inline">Inputs:</span>
          <button class="btn tiny" :disabled="locked" @click="addParam(bp)">+ Param</button>
        </div>

        <div v-for="(p, pIdx) in bp.params" :key="pIdx" class="row">
          <div class="prio-btns">
            <button type="button" class="btn-prio" :disabled="isBpLocked(bp) || pIdx === 0" title="Move up"
              @click="moveParam(bp, pIdx, -1)">
              ↑
            </button>
            <button type="button" class="btn-prio" :disabled="isBpLocked(bp) || pIdx === bp.params.length - 1" title="Move down"
              @click="moveParam(bp, pIdx, 1)">
              ↓
            </button>
          </div>
          <input
            v-model="p.name"
            class="input-param-name"
            :class="{ 'input-error': Boolean(getParamNameError(bp, pIdx)) }"
            :title="getParamNameError(bp, pIdx) || 'Unique parameter name'"
            placeholder="name"
            :disabled="isBpLocked(bp)"
            @focus="handleParamNameFocus(bp, pIdx)"
            @input="handleParamNameInput(bp, pIdx)"
            @blur="handleParamNameBlur(bp, pIdx)"
          />
          <input v-model="p.initial" class="input-init" placeholder="0" :disabled="isBpLocked(bp)" />
          <span>=</span>
          <FormulaInput v-model="p.formula" :suggestions="getBlueprintSuggestions(bp)"
            :title="`${bp.name}.${p.name} formula`" placeholder="formula" :disabled="isBpLocked(bp)" />
          <button class="btn tiny danger" :disabled="isBpLocked(bp)" @click="removeParam(bp, pIdx)">
            ×
          </button>
        </div>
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

.empty-hint {
  font-size: 11px;
  color: #475569;
}

.bp-card {
  background: #0f131c;
  border: 1px solid #1e293b;
  border-radius: 4px;
  margin-bottom: 6px;
}

.bp-header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  cursor: pointer;
  user-select: none;
}

.caret {
  font-size: 10px;
  color: #64748b;
}

.ports-preview {
  font-size: 10px;
  color: #64748b;
  margin-left: auto;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.bp-body {
  padding: 8px;
  border-top: 1px solid #1e293b;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.row {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
}

.label-inline {
  color: #94a3b8;
  font-size: 11px;
}

.input-name {
  width: 96px;
  background: #090b10;
  border: 1px solid #334155;
  color: #c084fc;
  padding: 5px 6px;
  border-radius: 3px;
  font-family: inherit;
  font-size: 13px;
}

.input-param-name {
  width: 58px;
  background: #090b10;
  border: 1px solid #334155;
  color: #cbd5e1;
  padding: 5px 6px;
  border-radius: 3px;
  font-family: inherit;
  font-size: 13px;
}

.input-init {
  width: 48px;
  background: #090b10;
  border: 1px solid #334155;
  color: #e2e8f0;
  padding: 5px 6px;
  border-radius: 3px;
  font-family: inherit;
  font-size: 13px;
}

.input-expr {
  flex: 1;
  min-width: 0;
  background: #090b10;
  border: 1px solid #334155;
  color: #34d399;
  padding: 2px 5px;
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
.input-param-name:disabled,
.input-init:disabled,
.input-expr:disabled {
  opacity: 0.65;
  color: #94a3b8;
}

.danger {
  color: #f87171;
  border-color: #7f1d1d;
}
</style>
