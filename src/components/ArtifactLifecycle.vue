<script setup lang="ts">
import type {
  AbsorbRule,
  ArtifactSpec,
  SpawnPayload,
} from '../core/types';
import FormulaInput, { type CompletionItem } from './FormulaInput.vue';
import ToggleSwitch from './ToggleSwitch.vue';

const props = defineProps<{
  artifact: ArtifactSpec;
  availableTemplateIds: Array<string>;
  selfSuggestions: Array<CompletionItem>;
  pairSuggestions: Array<CompletionItem>;
  locked: boolean;
}>();

function ensureLifecycle() {
  if (!props.artifact.lifecycle) {
    props.artifact.lifecycle = { spawns: [], absorbs: [], destroys: [] };
  }
  return props.artifact.lifecycle;
}

function addSpawnRule(): void {
  const lc = ensureLifecycle();
  const defaultTpl = props.availableTemplateIds[0] ?? props.artifact.id;
  lc.spawns.push({
    id: 'spawn_' + (lc.spawns.length + 1),
    conditionExpr: '0',
    payloads: [{ templateArtifactId: defaultTpl, initBindings: {} }],
  });
}

function removeSpawnRule(idx: number): void {
  ensureLifecycle().spawns.splice(idx, 1);
}

function addPayloadInit(payload: SpawnPayload): void {
  const key = 'p' + (Object.keys(payload.initBindings).length + 1);
  payload.initBindings[key] = '0';
}

function renameBindingKey(
  record: Record<string, string>,
  oldKey: string,
  newKey: string
): void {
  const trimmed = newKey.trim();
  if (!trimmed || trimmed === oldKey) return;
  const val = record[oldKey];
  delete record[oldKey];
  record[trimmed] = val;
}

function addAbsorbRule(): void {
  const lc = ensureLifecycle();
  lc.absorbs.push({
    id: 'absorb_' + (lc.absorbs.length + 1),
    requiredTargetParams: [],
    conditionExpr: '0',
    destroySelf: false,
    absorberEffects: {},
    spawns: [],
  });
}

function removeAbsorbRule(idx: number): void {
  ensureLifecycle().absorbs.splice(idx, 1);
}

function updateRequiredParams(rule: AbsorbRule, raw: string): void {
  rule.requiredTargetParams = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function addAbsorberEffect(rule: AbsorbRule): void {
  if (!rule.absorberEffects) rule.absorberEffects = {};
  const key = 'p' + (Object.keys(rule.absorberEffects).length + 1);
  rule.absorberEffects[key] = 'self.' + key;
}

function addAbsorbSpawn(rule: AbsorbRule): void {
  if (!rule.spawns) rule.spawns = [];
  const defaultTpl = props.availableTemplateIds[0] ?? props.artifact.id;
  rule.spawns.push({ templateArtifactId: defaultTpl, initBindings: {} });
}

function addDestroyRule(): void {
  const lc = ensureLifecycle();
  lc.destroys.push({
    id: 'destroy_' + (lc.destroys.length + 1),
    conditionExpr: '0',
  });
}

function removeDestroyRule(idx: number): void {
  ensureLifecycle().destroys.splice(idx, 1);
}
</script>

<template>
  <div class="lifecycle-box">
    <div class="sub-header">
      <span class="sub-label">Lifecycle Rules (Trigger &gt; 0)</span>
      <div class="btn-group">
        <button type="button" class="btn tiny" :disabled="locked" @click="addSpawnRule">
          + Spawn
        </button>
        <button type="button" class="btn tiny" :disabled="locked" @click="addAbsorbRule">
          + Absorb
        </button>
        <button type="button" class="btn tiny" :disabled="locked" @click="addDestroyRule">
          + Destroy
        </button>
      </div>
    </div>

    <!-- SPAWN RULES -->
    <div
      v-for="(sp, sIdx) in artifact.lifecycle?.spawns ?? []"
      :key="sp.id + sIdx"
      class="rule-card"
      :class="{ muted: sp.muted }"
    >
      <div class="row">
        <ToggleSwitch
          :model-value="!sp.muted"
          :disabled="locked"
          @update:model-value="sp.muted = !$event"
        />
        <span class="tag spawn">SPAWN</span>
        <span class="hint">if</span>
        <FormulaInput
          v-model="sp.conditionExpr"
          :suggestions="selfSuggestions"
          placeholder="condition > 0"
          :disabled="locked"
        />
        <button type="button" class="btn tiny danger" :disabled="locked" @click="removeSpawnRule(sIdx)">
          ×
        </button>
      </div>

      <div v-for="(pl, pIdx) in sp.payloads" :key="pIdx" class="sub-card">
        <div class="row">
          <span class="hint">Template:</span>
          <select v-model="pl.templateArtifactId" class="select-tpl" :disabled="locked">
            <option v-for="tid in availableTemplateIds" :key="tid" :value="tid">{{ tid }}</option>
          </select>
          <button
            type="button"
            class="btn tiny ml-auto"
            :disabled="locked"
            @click="addPayloadInit(pl)"
          >
            + Init Param
          </button>
        </div>
        <div v-for="(val, k) in pl.initBindings" :key="k" class="row indent">
          <input
            :value="k"
            class="input-key"
            :disabled="locked"
            @change="renameBindingKey(pl.initBindings, String(k), ($event.target as HTMLInputElement).value)"
          />
          <span>=</span>
          <FormulaInput
            v-model="pl.initBindings[k]"
            :suggestions="selfSuggestions"
            :disabled="locked"
          />
          <button
            type="button"
            class="btn tiny danger"
            :disabled="locked"
            @click="delete pl.initBindings[k]"
          >
            ×
          </button>
        </div>
      </div>
    </div>

    <!-- ABSORB RULES -->
    <div
      v-for="(ab, aIdx) in artifact.lifecycle?.absorbs ?? []"
      :key="ab.id + aIdx"
      class="rule-card"
      :class="{ muted: ab.muted }"
    >
      <div class="row">
        <ToggleSwitch
          :model-value="!ab.muted"
          :disabled="locked"
          @update:model-value="ab.muted = !$event"
        />
        <span class="tag absorb">ABSORB</span>
        <span class="hint">if</span>
        <FormulaInput
          v-model="ab.conditionExpr"
          :suggestions="pairSuggestions"
          placeholder="overlap > 0"
          :disabled="locked"
        />
        <button type="button" class="btn tiny danger" :disabled="locked" @click="removeAbsorbRule(aIdx)">
          ×
        </button>
      </div>

      <div class="row indent">
        <span class="hint">Target requires:</span>
        <input
          :value="ab.requiredTargetParams.join(', ')"
          class="input-req"
          placeholder="e.g. photonPhase, mass"
          :disabled="locked"
          @input="updateRequiredParams(ab, ($event.target as HTMLInputElement).value)"
        />
        <label class="chk-inline">
          <input v-model="ab.destroySelf" type="checkbox" :disabled="locked" />
          Destroy Self
        </label>
      </div>

      <div class="row indent">
        <button
          v-if="!ab.destroySelf"
          type="button"
          class="btn tiny"
          :disabled="locked"
          @click="addAbsorberEffect(ab)"
        >
          + Self Gain
        </button>
        <button type="button" class="btn tiny" :disabled="locked" @click="addAbsorbSpawn(ab)">
          + Spawn Product
        </button>
      </div>

      <template v-if="!ab.destroySelf && ab.absorberEffects">
        <div v-for="(_, effKey) in ab.absorberEffects" :key="effKey" class="row indent">
          <span class="hint">self.</span>
          <input
            :value="effKey"
            class="input-key"
            :disabled="locked"
            @change="renameBindingKey(ab.absorberEffects!, String(effKey), ($event.target as HTMLInputElement).value)"
          />
          <span>=</span>
          <FormulaInput
            v-model="ab.absorberEffects[effKey]"
            :suggestions="pairSuggestions"
            :disabled="locked"
          />
          <button
            type="button"
            class="btn tiny danger"
            :disabled="locked"
            @click="delete ab.absorberEffects![effKey]"
          >
            ×
          </button>
        </div>
      </template>

      <div v-for="(spProd, spIdx) in ab.spawns ?? []" :key="spIdx" class="sub-card indent">
        <div class="row">
          <span class="hint">Spawn:</span>
          <select v-model="spProd.templateArtifactId" class="select-tpl" :disabled="locked">
            <option v-for="tid in availableTemplateIds" :key="tid" :value="tid">{{ tid }}</option>
          </select>
          <button
            type="button"
            class="btn tiny ml-auto"
            :disabled="locked"
            @click="addPayloadInit(spProd)"
          >
            + Init
          </button>
          <button
            type="button"
            class="btn tiny danger"
            :disabled="locked"
            @click="ab.spawns!.splice(spIdx, 1)"
          >
            ×
          </button>
        </div>
        <div v-for="(_, k) in spProd.initBindings" :key="k" class="row indent">
          <input
            :value="k"
            class="input-key"
            :disabled="locked"
            @change="renameBindingKey(spProd.initBindings, String(k), ($event.target as HTMLInputElement).value)"
          />
          <span>=</span>
          <FormulaInput
            v-model="spProd.initBindings[k]"
            :suggestions="pairSuggestions"
            :disabled="locked"
          />
          <button
            type="button"
            class="btn tiny danger"
            :disabled="locked"
            @click="delete spProd.initBindings[k]"
          >
            ×
          </button>
        </div>
      </div>
    </div>

    <!-- DESTROY RULES -->
    <div
      v-for="(ds, dIdx) in artifact.lifecycle?.destroys ?? []"
      :key="ds.id + dIdx"
      class="rule-card"
      :class="{ muted: ds.muted }"
    >
      <div class="row">
        <ToggleSwitch
          :model-value="!ds.muted"
          :disabled="locked"
          @update:model-value="ds.muted = !$event"
        />
        <span class="tag destroy">DESTROY</span>
        <span class="hint">if</span>
        <FormulaInput
          v-model="ds.conditionExpr"
          :suggestions="selfSuggestions"
          placeholder="condition > 0"
          :disabled="locked"
        />
        <button type="button" class="btn tiny danger" :disabled="locked" @click="removeDestroyRule(dIdx)">
          ×
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.lifecycle-box {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed #1e293b;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sub-header,
.btn-group,
.row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.sub-header {
  justify-content: space-between;
}

.sub-label {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: #64748b;
  font-weight: bold;
}

.rule-card {
  background: #0f131c;
  border: 1px solid #1e293b;
  border-radius: 5px;
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.rule-card.muted > .row > *:not(.toggle) {
  opacity: 0.4;
}

.sub-card {
  background: #090b10;
  border: 1px solid #1e293b;
  border-radius: 4px;
  padding: 5px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.indent {
  padding-left: 22px;
}

.ml-auto {
  margin-left: auto;
}

.tag {
  font-size: 10px;
  font-weight: bold;
  padding: 2px 5px;
  border-radius: 3px;
}

.tag.spawn { background: rgba(16, 185, 129, 0.2); color: #34d399; }
.tag.absorb { background: rgba(168, 85, 247, 0.2); color: #c084fc; }
.tag.destroy { background: rgba(239, 68, 68, 0.2); color: #f87171; }

.hint {
  font-size: 11px;
  color: #94a3b8;
}

.chk-inline {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: #cbd5e1;
  white-space: nowrap;
}

.select-tpl,
.input-req,
.input-key {
  background: #090b10;
  border: 1px solid #334155;
  color: #e2e8f0;
  padding: 3px 6px;
  border-radius: 4px;
  font-family: inherit;
  font-size: 12px;
}

.input-req {
  flex: 1;
  min-width: 0;
}

.input-key {
  width: 68px;
  color: #38bdf8;
}

.danger {
  color: #f87171;
  border-color: #7f1d1d;
}
</style>
