<script setup lang="ts">
import type { ArtifactSpec, Dimension } from '../core/types';
import FormulaInput, { type CompletionItem } from './FormulaInput.vue';
import ToggleSwitch from './ToggleSwitch.vue';

defineProps<{
  artifact: ArtifactSpec;
  dimension: Dimension;
  suggestions: Array<CompletionItem>;
  locked: boolean;
}>();
</script>

<template>
  <div class="outputs-box" data-tour="artifact-outputs">
    <!-- Coordinate projection bindings -->
    <div class="sub-header">
      <span class="sub-label">Render Position Bindings</span>
    </div>
    <div class="bind-row">
      <span class="axis">X</span>
      <FormulaInput
        v-model="artifact.positionBindings.x"
        :suggestions="suggestions"
        placeholder="0"
        :disabled="locked"
      />
      <template v-if="dimension !== '1D'">
        <span class="axis">Y</span>
        <FormulaInput
          v-model="artifact.positionBindings.y"
          :suggestions="suggestions"
          placeholder="0"
          :disabled="locked"
        />
      </template>
      <template v-if="dimension === '3D'">
        <span class="axis">Z</span>
        <FormulaInput
          v-model="artifact.positionBindings.z"
          :suggestions="suggestions"
          placeholder="0"
          :disabled="locked"
        />
      </template>
    </div>

    <!-- Per-Lens RGB projection formulas -->
    <div class="sub-header">
      <span class="sub-label">Lens RGB Projections</span>
    </div>

    <div
      v-for="lens in artifact.lenses"
      :key="lens.name"
      class="lens-group"
      :class="{ muted: lens.muted }"
    >
      <div class="lens-head">
        <span class="lens-name">{{ lens.name }}</span>
        <ToggleSwitch
          :model-value="!lens.muted"
          :disabled="locked"
          :title="lens.muted ? 'Lens muted (renders 0,0,0)' : 'Lens active'"
          @update:model-value="lens.muted = !$event"
        />
      </div>
      <div class="rgb-row">
        <span class="ch r">R</span>
        <FormulaInput v-model="lens.r" :suggestions="suggestions" :disabled="locked" />
        <span class="ch g">G</span>
        <FormulaInput v-model="lens.g" :suggestions="suggestions" :disabled="locked" />
        <span class="ch b">B</span>
        <FormulaInput v-model="lens.b" :suggestions="suggestions" :disabled="locked" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.outputs-box {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px dashed #1e293b;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sub-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.sub-label {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: #64748b;
  font-weight: bold;
}

.bind-row,
.rgb-row,
.lens-head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.lens-group {
  background: #0f131c;
  padding: 6px;
  border-radius: 5px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.lens-group.muted > .rgb-row {
  opacity: 0.4;
  transition: opacity 0.15s ease;
}

.lens-head {
  justify-content: space-between;
}

.lens-name {
  font-size: 12px;
  color: #cbd5e1;
  font-weight: bold;
}

.axis {
  font-size: 12px;
  color: #38bdf8;
  font-weight: bold;
}

.ch {
  font-size: 12px;
  font-weight: bold;
}
.ch.r { color: #f87171; }
.ch.g { color: #4ade80; }
.ch.b { color: #60a5fa; }
</style>
