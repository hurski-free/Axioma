<script setup lang="ts">
defineProps<{
  isRunning: boolean;
  activeLens: string;
  lenses: string[];
}>();

const emit = defineEmits<{
  start: [];
  pause: [];
  step: [];
  reset: [];
  selectLens: [lens: string];
}>();
</script>

<template>
  <div class="control-block">
    <div class="controls">
      <button v-if="!isRunning" class="btn primary" @click="emit('start')">▶ Run</button>
      <button v-else class="btn warn" @click="emit('pause')">❚❚ Pause</button>
      <button class="btn" :disabled="isRunning" @click="emit('step')">Step +1</button>
      <button class="btn" @click="emit('reset')">↺ Reset (t=0)</button>
    </div>

    <div class="section">
      <label class="label">Scientific Lens (Observation Spectrum)</label>
      <div class="lens-bar">
        <button
          v-for="lens in lenses"
          :key="lens"
          class="btn small"
          :class="{ active: activeLens === lens }"
          @click="emit('selectLens', lens)"
        >
          {{ lens }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.control-block {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.controls,
.lens-bar {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.label {
  display: block;
  font-size: 11px;
  color: #94a3b8;
  margin-bottom: 6px;
}
</style>
