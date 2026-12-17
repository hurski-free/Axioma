<script setup lang="ts">
import { ref } from 'vue';

import type { LevelSpec } from '../core/analyzer/level';
import type { GuidePreset } from '../core/analyzer/presets';
import type { Dimension, ProfileId } from '../core/types';

const props = defineProps<{
  mode: 'guide' | 'architect';
  guides: GuidePreset[];
  selectedGuideId: string;
  activeSpec: LevelSpec;
  description: string;
  hints?: Array<string>;
  locked: boolean;
}>();

const showHints = ref(false);
const sceneFileInput = ref<HTMLInputElement | null>(null);

const emit = defineEmits<{
  switchMode: [mode: 'guide' | 'architect'];
  selectGuide: [guideId: string];
  updateArchitect: [patch: { dimension?: Dimension; profile?: ProfileId; allowCutoff?: boolean }];
  exportScene: [];
  importScene: [file: File];
}>();

const profiles: ProfileId[] = ['Axioma_16_32', 'Axioma_32_64', 'Axioma_64_128', 'Axioma_128_256'];
// const dimensions: Dimension[] = ['1D', '2D', '3D'];
const dimensions: Dimension[] = ['1D', '2D'];

function onGuideChange(e: Event): void {
  const val = (e.target as HTMLSelectElement).value;
  if (val) emit('selectGuide', val);
}

function triggerSceneImport(): void {
  sceneFileInput.value?.click();
}

function onSceneFileChange(e: Event): void {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file) {
    emit('importScene', file);
    input.value = '';
  }
}
</script>

<template>
  <div class="mode-card" data-tour="mode-selector">
    <div class="mode-tabs">
      <button
        type="button"
        class="tab-btn"
        :class="{ active: props.mode === 'guide' }"
        @click="emit('switchMode', 'guide')"
      >
        Guide Levels
      </button>
      <button
        type="button"
        class="tab-btn"
        :class="{ active: props.mode === 'architect' }"
        @click="emit('switchMode', 'architect')"
      >
        Architect Sandbox
      </button>
      <div class="scene-io-btns">
        <input
          ref="sceneFileInput"
          type="file"
          accept=".json,application/json"
          style="display: none"
          @change="onSceneFileChange"
        />
        <button
          type="button"
          class="io-btn"
          title="Export entire scene to JSON"
          @click="emit('exportScene')"
        >
          ⬇ Export
        </button>
        <button
          type="button"
          class="io-btn"
          title="Import full scene from JSON"
          :disabled="props.locked"
          @click="triggerSceneImport"
        >
          ⬆ Import
        </button>
      </div>
    </div>

    <!-- Guide Mode Selector -->
    <div v-if="props.mode === 'guide'" class="mode-body">
      <div v-if="props.activeSpec.id === 'onboarding_void'" class="tutorial-title">
        {{ props.activeSpec.title }}
      </div>
      <select v-else :value="props.selectedGuideId" class="select-full" @change="onGuideChange">
        <option v-for="g in props.guides" :key="g.level.id" :value="g.level.id">
          {{ g.level.title }} ({{ g.level.dimension }} · {{ g.level.profile }})
        </option>
      </select>

      <p class="desc">{{ props.description }}</p>

      <div v-if="props.hints && props.hints.length > 0" class="hints-box">
        <button type="button" class="hints-toggle" @click="showHints = !showHints">
          <span>💡 Formula &amp; Physics Hints ({{ props.hints.length }})</span>
          <span>{{ showHints ? '▲' : '▼' }}</span>
        </button>
        <ul v-if="showHints" class="hints-list">
          <li v-for="(hint, hIdx) in props.hints" :key="hIdx">{{ hint }}</li>
        </ul>
      </div>
    </div>

    <!-- Architect Sandbox Universe Config -->
    <div v-else class="mode-body">
      <div class="config-row">
        <label class="cfg-label">Space:</label>
        <select
          :value="props.activeSpec?.dimension ?? '2D'"
          class="select-cfg"
          :disabled="props.locked"
          @change="
            emit('updateArchitect', {
              dimension: ($event.target as HTMLSelectElement).value as Dimension,
            })
          "
        >
          <option v-for="d in dimensions" :key="d" :value="d">{{ d }}</option>
        </select>

        <label class="cfg-label">Profile:</label>
        <select
          :value="props.activeSpec?.profile ?? 'Axioma_32_64'"
          class="select-cfg"
          :disabled="props.locked"
          @change="
            emit('updateArchitect', {
              profile: ($event.target as HTMLSelectElement).value as ProfileId,
            })
          "
        >
          <option v-for="p in profiles" :key="p" :value="p">{{ p }}</option>
        </select>
      </div>

      <label class="chk-row">
        <input
          type="checkbox"
          :checked="Boolean(props.activeSpec?.allowCutoff)"
          :disabled="props.locked"
          @change="
            emit('updateArchitect', {
              allowCutoff: ($event.target as HTMLInputElement).checked,
            })
          "
        />
        <span>Allow Field Cutoff Optimization (R_max)</span>
      </label>
    </div>
  </div>
</template>


<style scoped>
.mode-card {
  background: #151b28;
  border: 1px solid #1e293b;
  border-radius: 6px;
  overflow: hidden;
}

.mode-tabs {
  display: flex;
  border-bottom: 1px solid #1e293b;
}

.tab-btn {
  flex: 1;
  background: #0f131c;
  color: #64748b;
  border: none;
  padding: 7px 10px;
  font-family: inherit;
  font-size: 11px;
  font-weight: bold;
  cursor: pointer;
}

.tab-btn.active {
  background: #151b28;
  color: #38bdf8;
  border-bottom: 2px solid #38bdf8;
}

.tab-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.mode-body {
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.select-full,
.select-cfg {
  background: #090b10;
  color: #e2e8f0;
  border: 1px solid #334155;
  padding: 4px 6px;
  border-radius: 4px;
  font-family: inherit;
  font-size: 11px;
}

.select-full {
  width: 100%;
}

.desc {
  font-size: 11px;
  color: #94a3b8;
  line-height: 1.4;
}

.config-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.cfg-label {
  font-size: 11px;
  color: #94a3b8;
}

.chk-row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: #cbd5e1;
}

.hints-box {
  background: #0f131c;
  border: 1px solid #1e293b;
  border-radius: 4px;
  overflow: hidden;
}

.hints-toggle {
  width: 100%;
  background: transparent;
  border: none;
  color: #38bdf8;
  font-family: inherit;
  font-size: 11px;
  padding: 5px 8px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  cursor: pointer;
}

.hints-toggle:hover {
  background: #131824;
}

.hints-list {
  padding: 6px 10px 8px 22px;
  border-top: 1px solid #1e293b;
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 11px;
  color: #cbd5e1;
  line-height: 1.4;
}

.scene-io-btns {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 0 6px;
  background: #090b10;
  border-left: 1px solid #1e293b;
}

.io-btn {
  background: #131824;
  border: 1px solid #334155;
  color: #cbd5e1;
  font-family: inherit;
  font-size: 10px;
  padding: 3px 6px;
  border-radius: 3px;
  cursor: pointer;
}

.io-btn:hover:not(:disabled) {
  border-color: #38bdf8;
  color: #38bdf8;
}

.io-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

</style>
