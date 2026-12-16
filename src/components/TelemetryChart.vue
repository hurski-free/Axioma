<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';

export interface ChartSeries {
  id: string;
  label: string;
  color: string;
  values: number[];
  rawLabels?: string[];
  unit?: string;
}

const props = defineProps<{
  title: string;
  ticks: number[];
  series: ChartSeries[];
  normalized?: boolean;
}>();

const wrapRef = ref<HTMLElement | null>(null);
const canvasRef = ref<HTMLCanvasElement | null>(null);

const hoverIndex = ref<number | null>(null);
const hoverX = ref(0);

const viewStart = ref(0);
const viewEnd = ref(0);
const isZoomed = ref(false);
const isDragging = ref(false);
let dragStartX = 0;
let dragStartViewStart = 0;
let dragStartViewEnd = 0;

let resizeObserver: ResizeObserver | null = null;

const visibleRangeLabel = computed(() => {
  const total = props.ticks.length;
  if (total === 0) return '0 ticks';
  const s = Math.max(0, Math.min(total - 1, viewStart.value));
  const e = Math.max(s, Math.min(total - 1, viewEnd.value));
  return `#${props.ticks[s]} – #${props.ticks[e]} (${e - s + 1} ticks)`;
});

function resetZoom(): void {
  isZoomed.value = false;
  viewStart.value = 0;
  viewEnd.value = Math.max(0, props.ticks.length - 1);
  draw();
}

function zoomByFactor(factor: number, anchorRatio = 0.5): void {
  const total = props.ticks.length;
  if (total <= 2) return;

  const curStart = viewStart.value;
  const curEnd = viewEnd.value;
  const curSpan = Math.max(1, curEnd - curStart);
  const nextSpan = Math.max(4, Math.min(total - 1, Math.round(curSpan * factor)));

  if (nextSpan >= total - 1) {
    resetZoom();
    return;
  }

  const anchorIdx = curStart + curSpan * anchorRatio;
  let nextStart = Math.round(anchorIdx - nextSpan * anchorRatio);
  let nextEnd = nextStart + nextSpan;

  if (nextStart < 0) {
    nextStart = 0;
    nextEnd = nextSpan;
  }
  if (nextEnd > total - 1) {
    nextEnd = total - 1;
    nextStart = Math.max(0, nextEnd - nextSpan);
  }

  isZoomed.value = true;
  viewStart.value = nextStart;
  viewEnd.value = nextEnd;
  draw();
}

function formatCompact(val: number): string {
  if (Math.abs(val) >= 1_000_000) return (val / 1_000_000).toFixed(2) + 'M';
  if (Math.abs(val) >= 1_000) return (val / 1_000).toFixed(1) + 'k';
  if (Number.isInteger(val)) return String(val);
  return val.toFixed(3);
}

function draw(): void {
  const canvas = canvasRef.value;
  const wrap = wrapRef.value;
  if (!canvas || !wrap) return;

  const width = wrap.clientWidth;
  const height = wrap.clientHeight;
  if (width <= 0 || height <= 0) return;

  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  canvas.style.width = width + 'px';
  canvas.style.height = height + 'px';

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(dpr, dpr);

  const padLeft = 58;
  const padRight = 16;
  const padTop = 14;
  const padBottom = 24;
  const plotW = Math.max(1, width - padLeft - padRight);
  const plotH = Math.max(1, height - padTop - padBottom);

  ctx.fillStyle = '#090b10';
  ctx.fillRect(0, 0, width, height);

  const totalPoints = props.ticks.length;
  const startIdx = totalPoints === 0 ? 0 : Math.max(0, Math.min(totalPoints - 1, viewStart.value));
  const endIdx = totalPoints === 0 ? 0 : Math.max(startIdx, Math.min(totalPoints - 1, viewEnd.value));
  const span = endIdx - startIdx + 1;

  let bounds = props.series.map((s) => {
    let min = Infinity;
    let max = -Infinity;
    for (let i = startIdx; i <= endIdx && i < s.values.length; i++) {
      const v = s.values[i];
      if (v < min) min = v;
      if (v > max) max = v;
    }
    if (!Number.isFinite(min)) {
      min = 0;
      max = 1;
    }
    if (min === max) {
      min = min === 0 ? 0 : min * 0.9;
      max = max === 0 ? 1 : max * 1.1;
    }
    return { min, max };
  });

  if (!props.normalized && bounds.length > 1) {
    let globalMin = Infinity;
    let globalMax = -Infinity;
    for (const b of bounds) {
      if (b.min < globalMin) globalMin = b.min;
      if (b.max > globalMax) globalMax = b.max;
    }
    if (globalMin === globalMax) {
      globalMin = 0;
      globalMax = globalMax === 0 ? 1 : globalMax * 1.1;
    }
    bounds = bounds.map(() => ({ min: globalMin, max: globalMax }));
  }

  ctx.strokeStyle = '#181e2c';
  ctx.lineWidth = 1;
  ctx.font = '11px ui-monospace, monospace';
  ctx.fillStyle = '#64748b';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';

  for (let step = 0; step <= 5; step++) {
    const ratio = step / 5;
    const y = padTop + plotH - ratio * plotH;

    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(padLeft + plotW, y);
    ctx.stroke();

    if (props.normalized) {
      ctx.fillText(`${Math.round(ratio * 100)}%`, padLeft - 6, y);
    } else if (bounds.length > 0) {
      const val = bounds[0].min + ratio * (bounds[0].max - bounds[0].min);
      ctx.fillText(formatCompact(val), padLeft - 6, y);
    }
  }

  if (totalPoints > 0) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const labelCount = Math.min(8, span);
    for (let i = 0; i < labelCount; i++) {
      const idx =
        labelCount === 1
          ? startIdx
          : startIdx + Math.round((i / (labelCount - 1)) * (span - 1));
      const x =
        span === 1
          ? padLeft + plotW / 2
          : padLeft + ((idx - startIdx) / (span - 1)) * plotW;
      ctx.fillText(`#${props.ticks[idx]}`, x, padTop + plotH + 7);
    }
  }

  if (totalPoints === 0) {
    ctx.fillStyle = '#475569';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '13px ui-monospace, monospace';
    ctx.fillText('No data recorded yet', padLeft + plotW / 2, padTop + plotH / 2);
    return;
  }

  const stride = Math.max(1, Math.floor(span / (plotW * 2)));

  props.series.forEach((s, sIdx) => {
    const { min, max } = bounds[sIdx];
    const range = max - min || 1;

    ctx.strokeStyle = s.color;
    ctx.lineWidth = 1.8;
    ctx.beginPath();

    let started = false;
    for (let i = startIdx; i <= endIdx; i += stride) {
      const x =
        span === 1
          ? padLeft + plotW / 2
          : padLeft + ((i - startIdx) / (span - 1)) * plotW;
      const norm = (s.values[i] - min) / range;
      const y = padTop + plotH - norm * plotH;

      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    }

    if ((endIdx - startIdx) % stride !== 0 && span > 1) {
      const x = padLeft + plotW;
      const norm = (s.values[endIdx] - min) / range;
      const y = padTop + plotH - norm * plotH;
      ctx.lineTo(x, y);
    }

    ctx.stroke();
  });

  if (hoverIndex.value !== null && hoverIndex.value >= startIdx && hoverIndex.value <= endIdx) {
    const idx = hoverIndex.value;
    const x =
      span === 1
        ? padLeft + plotW / 2
        : padLeft + ((idx - startIdx) / (span - 1)) * plotW;

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x, padTop);
    ctx.lineTo(x, padTop + plotH);
    ctx.stroke();
    ctx.setLineDash([]);

    props.series.forEach((s, sIdx) => {
      const { min, max } = bounds[sIdx];
      const range = max - min || 1;
      const norm = (s.values[idx] - min) / range;
      const y = padTop + plotH - norm * plotH;

      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
    });
  }
}

function onWheel(e: WheelEvent): void {
  e.preventDefault();
  const wrap = wrapRef.value;
  if (!wrap || props.ticks.length <= 2) return;

  const rect = wrap.getBoundingClientRect();
  const padLeft = 58;
  const padRight = 16;
  const plotW = Math.max(1, rect.width - padLeft - padRight);
  const anchorRatio = Math.max(0, Math.min(1, (e.clientX - rect.left - padLeft) / plotW));

  zoomByFactor(e.deltaY < 0 ? 0.75 : 1.33, anchorRatio);
}

function onPointerDown(e: MouseEvent): void {
  if (e.button !== 0 || !isZoomed.value) return;
  isDragging.value = true;
  dragStartX = e.clientX;
  dragStartViewStart = viewStart.value;
  dragStartViewEnd = viewEnd.value;
}

function onMouseMove(e: MouseEvent): void {
  const wrap = wrapRef.value;
  const totalPoints = props.ticks.length;
  if (!wrap || totalPoints === 0) return;

  const rect = wrap.getBoundingClientRect();
  const padLeft = 58;
  const padRight = 16;
  const plotW = Math.max(1, rect.width - padLeft - padRight);

  if (isDragging.value) {
    const span = dragStartViewEnd - dragStartViewStart;
    const dxPx = e.clientX - dragStartX;
    const shiftIdx = Math.round((-dxPx / plotW) * span);

    let nextStart = dragStartViewStart + shiftIdx;
    let nextEnd = dragStartViewEnd + shiftIdx;
    if (nextStart < 0) {
      nextStart = 0;
      nextEnd = span;
    }
    if (nextEnd > totalPoints - 1) {
      nextEnd = totalPoints - 1;
      nextStart = Math.max(0, nextEnd - span);
    }
    viewStart.value = nextStart;
    viewEnd.value = nextEnd;
    draw();
    return;
  }

  const relX = e.clientX - rect.left;
  const clamped = Math.max(0, Math.min(plotW, relX - padLeft));
  const ratio = clamped / plotW;

  const s = viewStart.value;
  const eIdx = viewEnd.value;
  hoverIndex.value = s + Math.round(ratio * (eIdx - s));
  hoverX.value = relX;
  draw();
}

function onPointerUp(): void {
  isDragging.value = false;
}

function onMouseLeave(): void {
  isDragging.value = false;
  hoverIndex.value = null;
  draw();
}

watch(
  () => props.ticks.length,
  (nextLen) => {
    if (!isZoomed.value) {
      viewStart.value = 0;
      viewEnd.value = Math.max(0, nextLen - 1);
    }
    draw();
  },
  { immediate: true }
);

watch(() => props.series, draw, { deep: true });

onMounted(() => {
  draw();
  if (wrapRef.value) {
    resizeObserver = new ResizeObserver(() => draw());
    resizeObserver.observe(wrapRef.value);
  }
  window.addEventListener('mouseup', onPointerUp);
});
onUnmounted(() => {
  resizeObserver?.disconnect();
  window.removeEventListener('mouseup', onPointerUp);
});
</script>

<template>
  <div class="chart-card">
    <div class="chart-head">
      <span class="chart-title">{{ title }}</span>

      <div class="legend">
        <span v-for="s in series" :key="s.id" class="legend-item">
          <i class="dot" :style="{ background: s.color }"></i>
          <span>{{ s.label }}</span>
        </span>
      </div>

      <div class="zoom-controls">
        <span class="range-label">{{ visibleRangeLabel }}</span>
        <button type="button" class="btn tiny" title="Zoom In (Wheel Up)" @click="zoomByFactor(0.75)">
          +
        </button>
        <button type="button" class="btn tiny" title="Zoom Out (Wheel Down)" @click="zoomByFactor(1.33)">
          -
        </button>
        <button
          type="button"
          class="btn tiny"
          :disabled="!isZoomed"
          title="Reset Zoom"
          @click="resetZoom"
        >
          Reset
        </button>
      </div>
    </div>

    <div
      ref="wrapRef"
      class="canvas-wrap"
      :class="{ zoomable: isZoomed, dragging: isDragging }"
      @wheel="onWheel"
      @mousedown="onPointerDown"
      @mousemove="onMouseMove"
      @mouseleave="onMouseLeave"
    >
      <canvas ref="canvasRef"></canvas>

      <div
        v-if="hoverIndex !== null && ticks[hoverIndex] !== undefined"
        class="tooltip"
        :style="{
          left: Math.min((wrapRef?.clientWidth ?? 300) - 185, Math.max(8, hoverX + 12)) + 'px',
        }"
      >
        <div class="tt-tick">Tick #{{ ticks[hoverIndex] }}</div>
        <div v-for="s in series" :key="s.id" class="tt-row">
          <span class="tt-name" :style="{ color: s.color }">{{ s.label }}:</span>
          <strong>
            {{
              s.rawLabels
                ? s.rawLabels[hoverIndex]
                : `${formatCompact(s.values[hoverIndex])}${s.unit ? ' ' + s.unit : ''}`
            }}
          </strong>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.chart-card {
  flex: 1;
  min-height: 0;
  background: #131824;
  border: 1px solid #1e293b;
  border-radius: 6px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.chart-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  flex-shrink: 0;
}

.chart-title {
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  color: #cbd5e1;
  font-weight: bold;
}

.legend {
  display: flex;
  gap: 12px;
  font-size: 11px;
  color: #94a3b8;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 5px;
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  display: inline-block;
}

.zoom-controls {
  display: flex;
  align-items: center;
  gap: 6px;
}

.range-label {
  font-size: 11px;
  color: #64748b;
  margin-right: 4px;
}

.canvas-wrap {
  position: relative;
  flex: 1;
  min-height: 0;
  width: 100%;
  border: 1px solid #1e293b;
  border-radius: 4px;
  overflow: hidden;
  cursor: crosshair;
}

.canvas-wrap.zoomable {
  cursor: grab;
}

.canvas-wrap.dragging {
  cursor: grabbing;
}

canvas {
  display: block;
}

.tooltip {
  position: absolute;
  top: 10px;
  background: rgba(15, 19, 28, 0.94);
  border: 1px solid #38bdf8;
  border-radius: 5px;
  padding: 6px 9px;
  font-size: 11px;
  pointer-events: none;
  z-index: 10;
  min-width: 165px;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.65);
}

.tt-tick {
  color: #38bdf8;
  font-weight: bold;
  margin-bottom: 3px;
  border-bottom: 1px solid #1e293b;
  padding-bottom: 2px;
}

.tt-row {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  color: #e2e8f0;
  line-height: 1.4;
}
</style>
