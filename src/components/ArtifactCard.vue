<script setup lang="ts">
import { computed, ref, watch } from 'vue';

import { buildFieldSuggestions, buildSelfSuggestions } from '../composables/useAutocomplete.ts';
import { useConfirm } from '../composables/useConfirm';
import type { ArtifactLockRule } from '../core/analyzer/level';
import type { ArtifactSpec, BlockBlueprint, BlockInstance, Dimension, MacroDef } from '../core/types';

import ArtifactOutputs from './ArtifactOutputs.vue';
import ArtifactLifecycle from './ArtifactLifecycle.vue';

import FormulaInput from './FormulaInput.vue';
import ToggleSwitch from './ToggleSwitch.vue';

const props = defineProps<{
  artifact: ArtifactSpec;
  allArtifactIds: Array<string>;
  blueprints: Array<BlockBlueprint>;
  macros: Array<MacroDef>;
  dimension: Dimension;
  allowCutoff: boolean;
  locked: boolean;
  lockRule?: ArtifactLockRule;
  canRemove?: boolean;
  collapsed?: boolean;
  availableTemplateIds: Array<string>;
}>();

const emit = defineEmits<{
  remove: [];
  saveTemplate: [];
  exportJson: [];
  toggleCollapse: [];
}>();

const presetParamNames = ref<Set<string>>(
  new Set(props.artifact.items.map((i) => (i.kind === 'param' ? i.name : i.instanceName)))
);

watch(
  () => props.lockRule,
  () => {
    presetParamNames.value = new Set(
      props.artifact.items.map((i) => (i.kind === 'param' ? i.name : i.instanceName))
    );
  }
);

const expandedBlockInits = ref<Record<number, boolean>>({});
const lastValidArtifactId = ref(props.artifact.id);
const lastValidItemNames = ref<Record<number, string>>({});

const { ask } = useConfirm();
const selectedBlueprintId = ref<string>('');

const lockMode = computed(() => props.lockRule?.mode ?? 'editable');
const isSealed = computed(() => lockMode.value === 'sealed');
const isStructLocked = computed(
  () => props.locked || lockMode.value === 'readonly' || lockMode.value === 'sealed' || lockMode.value === 'partial'
);

const canRemoveCard = computed(() => {
  if (props.locked) return false;
  if (props.lockRule?.canRemove !== undefined) {
    return props.lockRule.canRemove;
  }
  if (props.canRemove === false) return false;
  return lockMode.value === 'editable';
});

const canAddItems = computed(() => {
  if (props.locked) return false;
  if (lockMode.value === 'editable') return true;
  if (lockMode.value === 'partial') return Boolean(props.lockRule?.canAddItems);
  return false;
});

const canEditFields = computed(() => {
  if (props.locked) return false;
  if (lockMode.value === 'editable') return true;
  if (lockMode.value === 'partial') return Boolean(props.lockRule?.canEditFields);
  return false;
});

const canEditLifecycle = computed(() => {
  if (props.locked) return false;
  if (lockMode.value === 'editable') return true;
  if (lockMode.value === 'partial') return Boolean(props.lockRule?.canEditLifecycle);
  return false;
});

function isCustomAddedItem(name: string): boolean {
  return (
    !props.locked &&
    lockMode.value === 'partial' &&
    Boolean(props.lockRule?.canAddItems) &&
    !presetParamNames.value.has(name)
  );
}

function canEditParamInitial(paramName: string): boolean {
  if (props.locked) return false;
  if (lockMode.value === 'editable') return true;
  if (lockMode.value === 'partial') {
    if (props.lockRule?.editableInitials?.includes(paramName)) return true;
    return isCustomAddedItem(paramName);
  }
  return false;
}

function canEditParamFormula(paramName: string): boolean {
  if (props.locked) return false;
  if (lockMode.value === 'editable') return true;
  if (lockMode.value === 'partial') {
    if (props.lockRule?.editableFormulas?.includes(paramName)) return true;
    return isCustomAddedItem(paramName);
  }
  return false;
}

const publicParamNames = computed<Array<string>>(() => {
  const names = new Array<string>();
  for (const item of props.artifact.items) {
    if (item.muted) continue;
    if (item.kind === 'param') {
      names.push(item.name);
    } else {
      const bp = getBlueprint(item.blueprintId);
      if (bp) {
        for (const p of bp.params) {
          names.push(`${item.instanceName}.${p.name}`);
        }
      }
    }
  }
  return names;
});

const selfSuggestions = computed(() =>
  buildSelfSuggestions(props.artifact, props.blueprints, props.macros)
);

const fieldSuggestions = computed(() =>
  buildFieldSuggestions(props.artifact, props.blueprints, props.macros)
);

async function confirmRemoveArtifact(): Promise<void> {
  const ok = await ask({
    title: 'Delete Artifact',
    message: `Are you sure you want to delete "${props.artifact.id}"?`,
  });
  if (ok) emit('remove');
}

function addParam(): void {
  let idx = props.artifact.items.length + 1;
  let candidate = `p${idx}`;
  while (isItemNameTaken(candidate)) {
    idx++;
    candidate = `p${idx}`;
  }
  props.artifact.items.push({
    kind: 'param',
    name: candidate,
    initial: 0,
    formula: candidate,
  });
}

function addBlockInstance(): void {
  if (!selectedBlueprintId.value) return;
  const bp = props.blueprints.find((b) => b.id === selectedBlueprintId.value);
  if (!bp) return;

  let idx = 1;
  let candidate = `${bp.name}_${idx}`;
  while (isItemNameTaken(candidate)) {
    idx++;
    candidate = `${bp.name}_${idx}`;
  }

  props.artifact.items.push({
    kind: 'block',
    instanceName: candidate,
    blueprintId: bp.id,
  });
}

function toggleBlockInit(idx: number): void {
  expandedBlockInits.value[idx] = !expandedBlockInits.value[idx];
}

function setBlockOverride(item: BlockInstance, paramName: string, rawVal: string): void {
  if (!item.initialOverrides) {
    item.initialOverrides = {};
  }
  if (rawVal.trim() === '') {
    delete item.initialOverrides[paramName];
  } else {
    item.initialOverrides[paramName] = rawVal;
  }
}

function moveItem(idx: number, dir: -1 | 1): void {
  const target = idx + dir;
  if (target < 0 || target >= props.artifact.items.length) return;
  const list = props.artifact.items;
  const [item] = list.splice(idx, 1);
  list.splice(target, 0, item);
}

function removeItem(idx: number): void {
  props.artifact.items.splice(idx, 1);
}

function getBlueprint(id: string): BlockBlueprint | undefined {
  return props.blueprints.find((b) => b.id === id);
}

function addField(): void {
  props.artifact.fields.push({
    name: `Field_${props.artifact.fields.length + 1}`,
    targetParam: 'ax',
    formula: '0',
  });
}

function removeField(idx: number): void {
  props.artifact.fields.splice(idx, 1);
}

const artifactIdError = computed<string | null>(() => {
  const trimmed = props.artifact.id.trim();
  if (!trimmed) return 'Artifact ID cannot be empty';
  const count = props.allArtifactIds.filter((id) => id.trim() === trimmed).length;
  if (count > 1) return `Artifact "${trimmed}" already exists`;
  return null;
});

function handleArtifactIdFocus(): void {
  if (!artifactIdError.value) {
    lastValidArtifactId.value = props.artifact.id;
  }
}

function handleArtifactIdInput(): void {
  if (!artifactIdError.value) {
    lastValidArtifactId.value = props.artifact.id;
  }
}

function handleArtifactIdBlur(): void {
  props.artifact.id = props.artifact.id.trim();
  if (artifactIdError.value && lastValidArtifactId.value) {
    props.artifact.id = lastValidArtifactId.value;
  }
}

function isItemNameTaken(candidate: string, ignoreIdx = -1): boolean {
  return props.artifact.items.some((item, i) => {
    if (i === ignoreIdx) return false;
    const existingName = item.kind === 'param' ? item.name : item.instanceName;
    return existingName === candidate;
  });
}

function getItemNameError(idx: number): string | null {
  const item = props.artifact.items[idx];
  if (!item) return null;
  const raw = item.kind === 'param' ? item.name : item.instanceName;
  const trimmed = raw.trim();
  if (!trimmed) return 'Name cannot be empty';
  if (isItemNameTaken(trimmed, idx)) {
    return `"${trimmed}" is already used in this artifact`;
  }
  return null;
}

function handleItemNameFocus(idx: number): void {
  const item = props.artifact.items[idx];
  if (item && !getItemNameError(idx)) {
    lastValidItemNames.value[idx] = item.kind === 'param' ? item.name : item.instanceName;
  }
}

function handleItemNameInput(idx: number): void {
  const item = props.artifact.items[idx];
  if (item && !getItemNameError(idx)) {
    lastValidItemNames.value[idx] = item.kind === 'param' ? item.name : item.instanceName;
  }
}

function handleItemNameBlur(idx: number): void {
  const item = props.artifact.items[idx];
  if (!item) return;

  if (item.kind === 'param') {
    item.name = item.name.trim();
    if (getItemNameError(idx) && lastValidItemNames.value[idx]) {
      item.name = lastValidItemNames.value[idx];
    }
  } else {
    item.instanceName = item.instanceName.trim();
    if (getItemNameError(idx) && lastValidItemNames.value[idx]) {
      item.instanceName = lastValidItemNames.value[idx];
    }
  }
}
</script>

<template>
  <div class="artifact-card" :class="{ muted: artifact.muted, sealed: isSealed }">
    <div class="art-header">
      <div class="header-left">
        <button type="button" class="caret-btn" :title="props.collapsed ? 'Expand artifact' : 'Collapse artifact'"
          @click="emit('toggleCollapse')">
          {{ props.collapsed ? '▶' : '▼' }}
        </button>
        <input
          v-model="artifact.id"
          class="input-art-id"
          :class="{ 'input-error': Boolean(artifactIdError) }"
          :title="artifactIdError || 'Unique artifact ID'"
          :disabled="isStructLocked"
          @focus="handleArtifactIdFocus"
          @input="handleArtifactIdInput"
          @blur="handleArtifactIdBlur"
        />
        <span v-if="lockMode !== 'editable'" class="lock-pill" :class="lockMode">
          {{ lockMode === 'sealed' ? '⬛ BLACK BOX' : lockMode === 'readonly' ? '🔒 LOCKED' : '✎ PARTIAL' }}
        </span>
        <span v-if="props.collapsed" class="collapsed-meta">
          <template v-if="isSealed">[Sealed Axioms]</template>
          <template v-else>({{ artifact.items.length }} items · {{ artifact.fields.length }} fields)</template>
        </span>
      </div>

      <div class="header-actions">
        <button v-if="!isSealed" class="btn tiny" title="Save to Library" @click="emit('saveTemplate')">Save</button>
        <button v-if="!isSealed" class="btn tiny" title="Copy Artifact JSON" @click="emit('exportJson')">JSON</button>
        <ToggleSwitch :model-value="!artifact.muted" :disabled="isStructLocked"
          :title="artifact.muted ? 'Artifact muted' : 'Artifact active'"
          @update:model-value="artifact.muted = !$event" />
        <button class="btn tiny danger" :disabled="!canRemoveCard" title="Delete artifact" @click="confirmRemoveArtifact">
          ×
        </button>
      </div>
    </div>

    <div v-if="!props.collapsed" data-tour="artifact-full-body" class="card-body-wrap">
      <!-- Sealed Black Box View -->
      <div v-if="isSealed" class="sealed-box">
        <div class="sealed-title">⬛ SEALED ANOMALY — Internal laws &amp; equations are hidden</div>
        <div class="sealed-sub">
          Observe its behavior via Scientific Lenses or build probe artifacts to interact with its exposed parameters.
        </div>
        <div v-if="publicParamNames.length > 0" class="sealed-params">
          <span class="sealed-lbl">Exposed parameters:</span>
          <span v-for="pName in publicParamNames" :key="pName" class="param-chip">{{ pName }}</span>
        </div>
      </div>

      <!-- Normal / Readonly / Partial View -->
      <template v-else>
        <!-- Unified Ordered List: Parameters & Blocks -->
        <div data-tour="artifact-execution" class="exec-section">
          <div class="sub-header">
            <span class="sub-label">Execution Order (Top → Bottom)</span>
            <div v-if="canAddItems" class="inline-add">
              <button class="btn tiny" @click="addParam">+ Param</button>
              <template v-if="blueprints.length > 0">
                <select v-model="selectedBlueprintId" class="select-bp">
                  <option value="" disabled>Blueprint...</option>
                  <option v-for="bp in blueprints" :key="bp.id" :value="bp.id">{{ bp.name }}</option>
                </select>
                <button class="btn tiny" :disabled="!selectedBlueprintId" @click="addBlockInstance">
                  + Block
                </button>
              </template>
            </div>
          </div>

          <div v-if="artifact.items.length === 0" class="empty-hint">
            Empty vacuum entity. Add a parameter or block above.
          </div>
          <template v-for="(item, idx) in artifact.items" :key="idx">
            <!-- Parameter Item -->
            <div v-if="item.kind === 'param'" class="row" :class="{ muted: item.muted }">
              <ToggleSwitch :model-value="!item.muted" :disabled="isStructLocked && !isCustomAddedItem(item.name)"
                :title="item.muted ? 'Muted (excluded from tick)' : 'Active'"
                @update:model-value="item.muted = !$event" />
              <div class="prio-btns">
                <button class="btn-prio" :disabled="(isStructLocked && !isCustomAddedItem(item.name)) || idx === 0" title="Move up" @click="moveItem(idx, -1)">
                  ↑
                </button>
                <button class="btn-prio" :disabled="(isStructLocked && !isCustomAddedItem(item.name)) || idx === artifact.items.length - 1" title="Move down"
                  @click="moveItem(idx, 1)">
                  ↓
                </button>
              </div>
              <input
                v-model="item.name"
                class="input-param-name"
                :class="{ 'input-error': Boolean(getItemNameError(idx)) }"
                :title="getItemNameError(idx) || 'Unique parameter name'"
                :disabled="isStructLocked && !isCustomAddedItem(item.name)"
                @focus="handleItemNameFocus(idx)"
                @input="handleItemNameInput(idx)"
                @blur="handleItemNameBlur(idx)"
              />
              <input
                v-model="item.initial"
                class="input-init"
                :class="{ 'editable-highlight': lockMode === 'partial' && canEditParamInitial(item.name) }"
                :disabled="!canEditParamInitial(item.name)"
                title="Initial (t=0)"
              />
              <span class="eq">=</span>
              <FormulaInput
                v-model="item.formula"
                :suggestions="selfSuggestions"
                placeholder="formula"
                :disabled="!canEditParamFormula(item.name)"
              />
              <button class="btn tiny danger" :disabled="isStructLocked && !isCustomAddedItem(item.name)" @click="removeItem(idx)">×</button>
            </div>

            <!-- Block Instance Item -->
            <div v-else class="block-item-wrap" :class="{ muted: item.muted }">
              <div class="row">
                <ToggleSwitch :model-value="!item.muted" :disabled="isStructLocked && !isCustomAddedItem(item.instanceName)"
                  :title="item.muted ? 'Block muted' : 'Block active'" @update:model-value="item.muted = !$event" />
                <div class="prio-btns">
                  <button class="btn-prio" :disabled="(isStructLocked && !isCustomAddedItem(item.instanceName)) || idx === 0" title="Move up" @click="moveItem(idx, -1)">
                    ↑
                  </button>
                  <button class="btn-prio" :disabled="(isStructLocked && !isCustomAddedItem(item.instanceName)) || idx === artifact.items.length - 1" title="Move down"
                    @click="moveItem(idx, 1)">
                    ↓
                  </button>
                </div>
                <input
                  v-model="item.instanceName"
                  class="input-blk-name"
                  :class="{ 'input-error': Boolean(getItemNameError(idx)) }"
                  :title="getItemNameError(idx) || 'Unique block instance name'"
                  :disabled="isStructLocked && !isCustomAddedItem(item.instanceName)"
                  @focus="handleItemNameFocus(idx)"
                  @input="handleItemNameInput(idx)"
                  @blur="handleItemNameBlur(idx)"
                />
                <span class="bp-tag">Block · {{ getBlueprint(item.blueprintId)?.name ?? 'missing' }}</span>
                <button type="button" class="btn tiny ml-auto" title="Override initial values (t=0) for this instance"
                  @click="toggleBlockInit(idx)">
                  Init {{ expandedBlockInits[idx] ? '▲' : '▼' }}
                </button>
                <button class="btn tiny danger" :disabled="isStructLocked && !isCustomAddedItem(item.instanceName)" @click="removeItem(idx)">×</button>
              </div>

              <div v-if="expandedBlockInits[idx]" class="block-overrides">
                <div v-for="bpParam in getBlueprint(item.blueprintId)?.params ?? []" :key="bpParam.name"
                  class="override-chip">
                  <span class="ov-name">{{ bpParam.name }}:</span>
                  <input :value="item.initialOverrides?.[bpParam.name] ?? ''" :placeholder="String(bpParam.initial)"
                    class="input-ov" :disabled="!canEditParamInitial(`${item.instanceName}.${bpParam.name}`)"
                    @input="setBlockOverride(item, bpParam.name, ($event.target as HTMLInputElement).value)" />
                </div>
              </div>
            </div>
          </template>
        </div>
        <!-- Fields -->
        <div class="sub-header">
          <span class="sub-label">Fields (Inflow to targetParam)</span>
          <button v-if="canEditFields" class="btn tiny" @click="addField">+ Field</button>
        </div>

        <div v-for="(field, fIdx) in artifact.fields" :key="fIdx" class="field-box" :class="{ muted: field.muted }">
          <div class="row">
            <ToggleSwitch :model-value="!field.muted" :disabled="!canEditFields"
              :title="field.muted ? 'Field muted' : 'Field active'" @update:model-value="field.muted = !$event" />
            <span class="field-tag">→</span>
            <input v-model="field.targetParam" class="input-target" placeholder="target" :disabled="!canEditFields" />
            <FormulaInput v-model="field.formula" :suggestions="fieldSuggestions"
              placeholder="field formula (self.x, target.x)" :disabled="!canEditFields" />
            <button class="btn tiny danger" :disabled="!canEditFields" @click="removeField(fIdx)">×</button>
          </div>
          <div v-if="allowCutoff" class="row indent">
            <span class="cutoff-tag">Cutoff:</span>
            <FormulaInput v-model="field.cutoffExpr" :suggestions="fieldSuggestions" placeholder="cutoff expr (optional)"
              :disabled="!canEditFields" />
            <span>&gt;</span>
            <input v-model="field.cutoffThreshold" class="input-init" placeholder="max" :disabled="!canEditFields" />
          </div>
        </div>

        <ArtifactLifecycle :artifact="artifact" :available-template-ids="availableTemplateIds"
          :self-suggestions="selfSuggestions" :pair-suggestions="fieldSuggestions" :locked="!canEditLifecycle" />
      </template>

      <!-- Render outputs & lenses always remain accessible so player can visualize sealed anomalies -->
      <ArtifactOutputs :artifact="artifact" :dimension="dimension" :suggestions="selfSuggestions" :locked="locked" />
    </div>
  </div>
</template>


<style scoped>
.artifact-card {
  background: #131824;
  border: 1px solid #1e293b;
  border-radius: 6px;
  padding: 12px;
  margin-bottom: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.artifact-card.sealed {
  border-color: #4c1d95;
  background: #10121d;
}

.artifact-card.muted>*:not(.art-header) {
  opacity: 0.4;
  transition: opacity 0.15s ease;
}

.row.muted>*:not(.toggle),
.block-inst.muted>.row>*:not(.toggle),
.field-box.muted>.row>*:not(.toggle) {
  opacity: 0.4;
  transition: opacity 0.15s ease;
}

.art-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 4px;
}

.header-left,
.header-actions,
.inline-add,
.row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.lock-pill {
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 4px;
  font-weight: bold;
  letter-spacing: 0.4px;
}

.lock-pill.sealed {
  background: rgba(139, 92, 246, 0.2);
  color: #c4b5fd;
  border: 1px solid #6d28d9;
}

.lock-pill.readonly {
  background: rgba(245, 158, 11, 0.15);
  color: #fcd34d;
  border: 1px solid #b45309;
}

.lock-pill.partial {
  background: rgba(56, 189, 248, 0.15);
  color: #7dd3fc;
  border: 1px solid #0284c7;
}

.sealed-box {
  background: #090b10;
  border: 1px dashed #6d28d9;
  border-radius: 6px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sealed-title {
  font-size: 12px;
  font-weight: bold;
  color: #c4b5fd;
}

.sealed-sub {
  font-size: 11px;
  color: #94a3b8;
  line-height: 1.4;
}

.sealed-params {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 4px;
}

.sealed-lbl {
  font-size: 11px;
  color: #64748b;
}

.param-chip {
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 4px;
  background: #131824;
  border: 1px solid #334155;
  color: #38bdf8;
}

.editable-highlight {
  border-color: #38bdf8 !important;
  box-shadow: 0 0 0 1px rgba(56, 189, 248, 0.25);
}

.indent {
  padding-left: 26px;
}

.ml-auto {
  margin-left: auto;
}

.sub-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 6px;
}

.sub-label {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: #64748b;
  font-weight: bold;
}

.empty-hint {
  font-size: 12px;
  color: #475569;
  font-style: italic;
}

.block-inst,
.field-box {
  background: #0f131c;
  padding: 6px;
  border-radius: 5px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.bp-tag,
.port-in,
.cutoff-tag {
  font-size: 12px;
  color: #94a3b8;
}

.field-tag {
  font-size: 13px;
  color: #a78bfa;
  font-weight: bold;
}

.eq {
  color: #64748b;
  font-weight: bold;
}

.prio-btns {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.btn-prio {
  background: #1e293b;
  color: #94a3b8;
  border: none;
  font-size: 10px;
  line-height: 1;
  padding: 2px 4px;
  border-radius: 2px;
  cursor: pointer;
}

.btn-prio:hover:not(:disabled) {
  background: #334155;
  color: #e2e8f0;
}

.btn-prio:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.input-art-id {
  background: transparent;
  border: 1px solid transparent;
  color: #38bdf8;
  font-weight: bold;
  font-family: inherit;
  font-size: 15px;
  width: 170px;
}

.input-art-id:not(:disabled):focus {
  background: #090b10;
  border-color: #334155;
}

.select-bp {
  background: #090b10;
  color: #cbd5e1;
  border: 1px solid #334155;
  font-family: inherit;
  font-size: 12px;
  padding: 4px 6px;
  border-radius: 4px;
  max-width: 110px;
}

.input-blk-name {
  width: 96px;
  background: #090b10;
  border: 1px solid #334155;
  color: #c084fc;
  padding: 5px 6px;
  border-radius: 4px;
  font-family: inherit;
  font-size: 13px;
}

.input-param-name,
.input-target {
  width: 68px;
  background: #090b10;
  border: 1px solid #334155;
  color: #cbd5e1;
  padding: 5px 6px;
  border-radius: 4px;
  font-family: inherit;
  font-size: 13px;
}

.input-init {
  width: 64px;
  background: #090b10;
  border: 1px solid #334155;
  color: #e2e8f0;
  padding: 5px 6px;
  border-radius: 4px;
  font-family: inherit;
  font-size: 13px;
}

input:disabled,
select:disabled {
  opacity: 0.65;
}

.danger {
  color: #f87171;
  border-color: #7f1d1d;
}

.block-item-wrap {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.block-item-wrap.muted>.row>*:not(.toggle) {
  opacity: 0.4;
}

.block-overrides {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 6px 8px;
  background: #0c1018;
  border: 1px solid #1e293b;
  border-radius: 4px;
}

.override-chip {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
}

.ov-name {
  color: #94a3b8;
}

.input-ov {
  width: 60px;
  background: #090b10;
  border: 1px solid #334155;
  color: #38bdf8;
  padding: 3px 5px;
  border-radius: 3px;
  font-family: inherit;
  font-size: 12px;
}

.input-error {
  border-color: #ef4444 !important;
  background: rgba(220, 38, 38, 0.15) !important;
  color: #fca5a5 !important;
}

.exec-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
</style>