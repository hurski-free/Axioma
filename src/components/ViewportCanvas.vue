<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import type { ConditionProgress, ExperimentStatus } from '../core/analyzer';
import type { VisualGuideItem } from '../core/analyzer/level';
import type { Dimension } from '../core/types';
import type { RenderPoint } from '../core/vm';
import { Canvas2DRenderer } from '../renderer/canvas2d';

let wheelAccumulator = 0;
const WHEEL_THRESHOLD = 40;

const props = defineProps<{
  backend: 'js' | 'wasm';
  wasmAvailable: boolean;
  points: RenderPoint[];
  guides: VisualGuideItem[];
  conditions?: ConditionProgress[];
  dimension: Dimension;
  tick: number;
  maxTicks: number;
  totalEnergy: string;
  status: ExperimentStatus;
  isRunning: boolean;
  activeLens: string;
  lenses: string[];
  initialZoom?: bigint;
}>();

const emit = defineEmits<{
  start: [];
  pause: [];
  step: [];
  reset: [];
  selectLens: [lens: string];
  openStats: [];
  selectBackend: [backend: 'js' | 'wasm'];
}>();

const viewportRef = ref<HTMLElement | null>(null);
const canvasRef = ref<HTMLCanvasElement | null>(null);
const objectivesCollapsed = ref(false);

const trailLength = ref<number>(0);

const zoomScale = ref(1n);
const offsetX = ref(0);
const offsetY = ref(0);
const isPanning = ref(false);

let lastMouseX = 0;
let lastMouseY = 0;
let renderer: Canvas2DRenderer | null = null;
let resizeObserver: ResizeObserver | null = null;

function drawFrame(): void {
  if (!renderer) return;
  renderer.render(
    props.points,
    props.guides,
    { offsetX: offsetX.value, offsetY: offsetY.value, scale: zoomScale.value },
    props.dimension,
    props.tick,
    trailLength.value,
  );
}

function onPointerDown(e: MouseEvent): void {
  if (e.button !== 0) return;
  isPanning.value = true;
  lastMouseX = e.clientX;
  lastMouseY = e.clientY;
}

function onPointerMove(e: MouseEvent): void {
  if (!isPanning.value) return;
  offsetX.value += e.clientX - lastMouseX;
  offsetY.value += e.clientY - lastMouseY;
  lastMouseX = e.clientX;
  lastMouseY = e.clientY;
  drawFrame();
}

function onPointerUp(): void {
  isPanning.value = false;
}

function zoomIn(): void {
  if (zoomScale.value <= 1n) return;
  const next = (zoomScale.value * 4n) / 5n;
  // Ensure scale always decreases by at least 1n when close to 1
  zoomScale.value = next >= zoomScale.value ? zoomScale.value - 1n : next;
}

function zoomOut(): void {
  const next = (zoomScale.value * 5n) / 4n;
  // Ensure scale always increases by at least 1n when close to 1
  zoomScale.value = next <= zoomScale.value ? zoomScale.value + 1n : next;
}

function onWheel(e: WheelEvent): void {
  e.preventDefault();
  wheelAccumulator += e.deltaY;

  if (Math.abs(wheelAccumulator) < WHEEL_THRESHOLD) return;

  if (wheelAccumulator < 0) {
    zoomIn();
  } else {
    zoomOut();
  }
  wheelAccumulator = 0;
}

function resetCamera(): void {
  offsetX.value = 0;
  offsetY.value = 0;
  zoomScale.value = props.initialZoom && props.initialZoom > 0n ? props.initialZoom : 1n;
  drawFrame();
}

const displayStatus = computed(() => {
  if (props.status === 'victory' || props.status === 'timeout') {
    return props.status;
  }
  if (props.isRunning) return 'running';
  return props.tick === 0 ? 'ready' : 'paused';
});

function handleResize(): void {
  if (!viewportRef.value || !renderer) return;
  const rect = viewportRef.value.getBoundingClientRect();
  renderer.resize(rect.width, rect.height);
  drawFrame();
}

watch(() => [props.points, props.guides, props.dimension, props.tick], drawFrame);
watch(zoomScale, drawFrame);

watch(
  () => props.initialZoom,
  () => resetCamera(),
  { immediate: true }
);

onMounted(() => {
  if (canvasRef.value && viewportRef.value) {
    renderer = new Canvas2DRenderer(canvasRef.value);
    handleResize();

    resizeObserver = new ResizeObserver(() => handleResize());
    resizeObserver.observe(viewportRef.value);

    window.addEventListener('mousemove', onPointerMove);
    window.addEventListener('mouseup', onPointerUp);
  }
});

onUnmounted(() => {
  resizeObserver?.disconnect();

  window.removeEventListener('mousemove', onPointerMove);
  window.removeEventListener('mouseup', onPointerUp);
});
</script>

<template>
  <main ref="viewportRef" class="viewport" data-tour="viewport-area">
    <div class="hud" data-tour="hud-controls">
      <!-- Playback Controls -->
      <div class="hud-group" data-tour="hud-playback">
        <button
          v-if="!isRunning"
          class="btn primary small"
          :disabled="status !== 'running'"
          @click="emit('start')"
        >
          ▶ Run
        </button>
        <button v-else class="btn warn small" @click="emit('pause')">❚❚ Pause</button>
        <button
          class="btn small"
          :disabled="isRunning || status !== 'running'"
          @click="emit('step')"
        >
          Step +1
        </button>
        <button class="btn small" @click="emit('reset')">↺ Reset</button>
      </div>

      <div class="divider"></div>

      <!-- Scientific Lens Selector -->
      <div class="hud-group">
        <span class="hud-label">Lens:</span>
        <select
          :value="activeLens"
          class="hud-select"
          @change="emit('selectLens', ($event.target as HTMLSelectElement).value)"
        >
          <option v-for="lens in lenses" :key="lens" :value="lens">{{ lens }}</option>
        </select>
      </div>

      <div class="hud-group" title="Trajectory trail length (ticks)">
        <span class="hud-label">Trails:</span>
        <select v-model.number="trailLength" class="hud-select" @change="drawFrame">
          <option :value="0">Off</option>
          <option :value="30">30 t</option>
          <option :value="80">80 t</option>
          <option :value="200">200 t</option>
        </select>
      </div>

      <div class="hud-group" title="Select compute backend">
        <span class="hud-label">Core:</span>
        <select
          :value="backend"
          class="hud-select"
          @change="emit('selectBackend', ($event.target as HTMLSelectElement).value as 'js' | 'wasm')"
        >
          <option value="js">JS (BigInt)</option>
          <option value="wasm" :disabled="!wasmAvailable">WASM (C)</option>
        </select>
      </div>


      <div class="divider"></div>

      <!-- Telemetry -->
      <div class="hud-group telemetry">
        <span>Tick: <strong>{{ tick }}</strong>/{{ maxTicks }}</span>
        <span>Energy: <strong>{{ totalEnergy }}</strong></span>
        <span class="status-badge" :class="displayStatus">{{ displayStatus.toUpperCase() }}</span>
        <button
          type="button"
          class="btn tiny"
          title="Open VM Performance Profiler"
          @click="emit('openStats')"
        >
          📊 Stats
        </button>
      </div>

      <!-- Zoom & Camera Controls -->
      <div class="hud-group ml-auto" data-tour="hud-zoom">
        <span class="hud-label">1px = {{ zoomScale.toString() }}</span>
        <button class="btn tiny" title="Zoom In" @click="zoomIn">+</button>
        <button class="btn tiny" title="Zoom Out" @click="zoomOut">-</button>
        <button class="btn tiny" title="Reset camera to (0,0)" @click="resetCamera">⌖ 0,0</button>
      </div>
    </div>

    <!-- Live Objectives Progress Card -->
    <div v-if="conditions && conditions.length > 0" class="objectives-hud">
      <div class="obj-header" @click="objectivesCollapsed = !objectivesCollapsed">
        <span class="obj-title">
          🎯 Objectives ({{ conditions.filter((c) => c.met).length }}/{{ conditions.length }})
        </span>
        <span class="obj-caret">{{ objectivesCollapsed ? '▼' : '▲' }}</span>
      </div>

      <div v-if="!objectivesCollapsed" class="obj-list">
        <div
          v-for="(cond, cIdx) in conditions"
          :key="cIdx"
          class="obj-item"
          :class="{ met: cond.met }"
        >
          <div class="obj-row">
            <span class="obj-check">{{ cond.met ? '✓' : '○' }}</span>
            <span class="obj-label">{{ cond.label }}</span>
            <span class="obj-val">{{ cond.currentText }}</span>
          </div>
          <div class="obj-bar-track">
            <div
              class="obj-bar-fill"
              :style="{ width: `${Math.round(cond.ratio * 100)}%` }"
            ></div>
          </div>
        </div>
      </div>
    </div>

    <div class="canvas-focus-anchor" data-tour="canvas-center"></div>
    <canvas ref="canvasRef" :class="{ grabbing: isPanning }" @mousedown="onPointerDown" @wheel="onWheel"></canvas>
  </main>
</template>

<style scoped>
.viewport {
  flex: 1;
  min-width: 0;
  position: relative;
  overflow: hidden;
}

canvas {
  display: block;
}

canvas.grabbing {
  cursor: grabbing;
}

.canvas-focus-anchor {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 280px;
  height: 280px;
  transform: translate(-50%, -50%);
  pointer-events: none;
}

.hud {
  position: absolute;
  top: 12px;
  left: 14px;
  right: 14px;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  background: rgba(15, 19, 28, 0.9);
  backdrop-filter: blur(6px);
  border: 1px solid #1e293b;
  padding: 8px 12px;
  border-radius: 6px;
  font-size: 12px;
  z-index: 20;
}

.hud-group {
  display: flex;
  align-items: center;
  gap: 6px;
}

.ml-auto {
  margin-left: auto;
}

.divider {
  width: 1px;
  height: 18px;
  background: #334155;
}

.hud-label {
  color: #94a3b8;
  font-size: 11px;
}

.hud-select {
  background: #090b10;
  color: #38bdf8;
  border: 1px solid #334155;
  padding: 4px 8px;
  border-radius: 4px;
  font-family: inherit;
  font-size: 12px;
  font-weight: bold;
}

.telemetry {
  gap: 14px;
}

.status-badge {
  font-weight: bold;
  padding: 2px 6px;
  border-radius: 4px;
  background: #1e293b;
}

.victory { color: #34d399; }
.timeout { color: #f87171; }
.running { color: #38bdf8; }
.ready { color: #94a3b8; }
.paused { color: #fbbf24; }

.objectives-hud {
  position: absolute;
  bottom: 14px;
  left: 14px;
  width: 340px;
  max-width: calc(100% - 28px);
  background: rgba(15, 19, 28, 0.9);
  backdrop-filter: blur(6px);
  border: 1px solid #1e293b;
  border-radius: 6px;
  padding: 8px 12px;
  font-size: 11px;
  z-index: 20;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.obj-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  cursor: pointer;
  user-select: none;
}

.obj-title {
  font-weight: bold;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: #e2e8f0;
}

.obj-caret {
  color: #64748b;
  font-size: 10px;
}

.obj-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.obj-item {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.obj-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.obj-check {
  color: #64748b;
  font-weight: bold;
  width: 12px;
  flex-shrink: 0;
}

.obj-item.met .obj-check {
  color: #34d399;
}

.obj-label {
  color: #cbd5e1;
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.obj-item.met .obj-label {
  color: #34d399;
}

.obj-val {
  color: #38bdf8;
  font-weight: bold;
  flex-shrink: 0;
}

.obj-item.met .obj-val {
  color: #34d399;
}

.obj-bar-track {
  height: 3px;
  background: #1e293b;
  border-radius: 2px;
  overflow: hidden;
}

.obj-bar-fill {
  height: 100%;
  background: #38bdf8;
  transition: width 0.12s ease;
}

.obj-item.met .obj-bar-fill {
  background: #34d399;
}
</style>
