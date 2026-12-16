<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import TelemetryChart, { type ChartSeries } from './TelemetryChart.vue';

export interface TickRecord {
  tick: number;
  durationMs: number;
  tickEnergy: string;
  entityCount: number;
}

type MainTab = 'charts' | 'summary' | 'log';
type ChartTab = 'combined' | 'duration' | 'entities' | 'energy';

const props = defineProps<{
  isOpen: boolean;
  records: TickRecord[];
}>();

const emit = defineEmits<{
  close: [];
  clear: [];
}>();

const activeTab = ref<MainTab>('charts');
const activeChart = ref<ChartTab>('combined');
const copied = ref(false);

const chartTabs: Array<{ id: ChartTab; label: string }> = [
  { id: 'duration', label: 'Execution Time (ms)' },
  { id: 'entities', label: 'Active Entities' },
  { id: 'energy', label: 'Action Energy' },
  { id: 'combined', label: 'Entities vs Action Energy' },
];

const stats = computed(() => {
  const count = props.records.length;
  if (count === 0) {
    return {
      count: 0,
      avgMs: 0,
      minMs: 0,
      maxMs: 0,
      totalMs: 0,
      peakEntities: 0,
      totalEnergy: 0n,
    };
  }

  let sumMs = 0;
  let minMs = Infinity;
  let maxMs = -Infinity;
  let peakEntities = 0;
  let totalEnergy = 0n;

  for (const r of props.records) {
    sumMs += r.durationMs;
    if (r.durationMs < minMs) minMs = r.durationMs;
    if (r.durationMs > maxMs) maxMs = r.durationMs;
    if (r.entityCount > peakEntities) peakEntities = r.entityCount;
    totalEnergy += BigInt(r.tickEnergy || '0');
  }

  return {
    count,
    avgMs: sumMs / count,
    minMs,
    maxMs,
    totalMs: sumMs,
    peakEntities,
    totalEnergy,
  };
});

const chartData = computed(() => {
  const ticks: number[] = [];
  const durations: number[] = [];
  const entities: number[] = [];
  const energies: number[] = [];
  const energyLabels: string[] = [];

  for (const r of props.records) {
    ticks.push(r.tick);
    durations.push(r.durationMs);
    entities.push(r.entityCount);
    energies.push(Number(r.tickEnergy || '0'));
    energyLabels.push(r.tickEnergy || '0');
  }

  const durationSeries: ChartSeries = {
    id: 'duration',
    label: 'Duration (ms)',
    color: '#34d399',
    values: durations,
    unit: 'ms',
  };

  const entitiesSeries: ChartSeries = {
    id: 'entities',
    label: 'Entities',
    color: '#38bdf8',
    values: entities,
  };

  const energySeries: ChartSeries = {
    id: 'energy',
    label: 'Tick Energy',
    color: '#c084fc',
    values: energies,
    rawLabels: energyLabels,
  };

  return {
    ticks,
    combined: [entitiesSeries, energySeries],
    duration: [durationSeries],
    entities: [entitiesSeries],
    energy: [energySeries],
  };
});

const activeChartMeta = computed(() => {
  if (activeChart.value === 'duration') {
    return {
      title: 'Execution Time per Tick (ms)',
      series: chartData.value.duration,
      normalized: false,
    };
  }
  if (activeChart.value === 'entities') {
    return {
      title: 'Active Entities per Tick',
      series: chartData.value.entities,
      normalized: false,
    };
  }
  if (activeChart.value === 'energy') {
    return {
      title: 'Action Energy per Tick',
      series: chartData.value.energy,
      normalized: false,
    };
  }
  return {
    title: 'Entities vs Action Energy',
    series: chartData.value.combined,
    normalized: false,
  };
});

function formatMs(val: number): string {
  return val.toFixed(3) + ' ms';
}

function onKeyDown(e: KeyboardEvent): void {
  if (props.isOpen && e.key === 'Escape') {
    emit('close');
  }
}

async function copyStatsJson(): Promise<void> {
  if (props.records.length === 0) return;

  const payload = {
    recordedTicks: stats.value.count,
    avgTickTimeMs: Number(stats.value.avgMs.toFixed(3)),
    minTickTimeMs: Number(stats.value.minMs.toFixed(3)),
    maxTickTimeMs: Number(stats.value.maxMs.toFixed(3)),
    peakActiveEntities: stats.value.peakEntities,
    totalRecordedEnergy: stats.value.totalEnergy.toString(),
    totalComputeTimeMs: Number(stats.value.totalMs.toFixed(3)),
  };

  await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
  copied.value = true;
  setTimeout(() => {
    copied.value = false;
  }, 1500);
}

onMounted(() => window.addEventListener('keydown', onKeyDown));
onUnmounted(() => window.removeEventListener('keydown', onKeyDown));
</script>

<template>
  <Teleport to="body">
    <div v-if="isOpen" class="modal-backdrop" @click.self="emit('close')">
      <div class="stats-modal">
        <header class="modal-header">
          <div class="title-group">
            <h3>Simulation Statistics</h3>
            <div class="tab-switch">
              <button type="button" class="tab-btn" :class="{ active: activeTab === 'charts' }"
                @click="activeTab = 'charts'">
                Charts
              </button>
              <button type="button" class="tab-btn" :class="{ active: activeTab === 'summary' }"
                @click="activeTab = 'summary'">
                Summary
              </button>
              <button type="button" class="tab-btn" :class="{ active: activeTab === 'log' }" @click="activeTab = 'log'">
                Tick Log ({{ records.length }})
              </button>
            </div>
          </div>

          <div class="header-actions">
            <button
              type="button"
              class="btn tiny"
              :disabled="records.length === 0"
              @click="emit('clear')"
            >
              Clear Data
            </button>
            <button type="button" class="btn tiny danger" @click="emit('close')">✕</button>
          </div>
        </header>

        <!-- TAB 1: CHARTS -->
        <section v-if="activeTab === 'charts'" class="charts-section">
          <div class="sub-tabs">
            <button v-for="ct in chartTabs" :key="ct.id" type="button" class="sub-tab-btn"
              :class="{ active: activeChart === ct.id }" @click="activeChart = ct.id">
              {{ ct.label }}
            </button>
          </div>

          <div class="chart-stage">
            <TelemetryChart :title="activeChartMeta.title" :ticks="chartData.ticks" :series="activeChartMeta.series"
              :normalized="activeChartMeta.normalized" />
          </div>
        </section>

        <!-- TAB 2: SUMMARY -->
        <section v-else-if="activeTab === 'summary'" class="summary-section">
          <div class="summary-toolbar">
            <span class="summary-hint">Aggregated benchmark &amp; telemetry metrics</span>
            <button
              type="button"
              class="btn tiny"
              :disabled="records.length === 0"
              @click="copyStatsJson"
            >
              {{ copied ? '✓ Copied JSON' : 'Copy Summary JSON' }}
            </button>
          </div>
          <div class="summary-grid">
            <div class="metric-card">
              <span class="metric-label">Recorded Ticks</span>
              <strong class="metric-value primary">{{ stats.count }}</strong>
            </div>

            <div class="metric-card">
              <span class="metric-label">Average Tick Time</span>
              <strong class="metric-value">{{ formatMs(stats.avgMs) }}</strong>
            </div>

            <div class="metric-card">
              <span class="metric-label">Min Tick Time</span>
              <strong class="metric-value good">{{ formatMs(stats.minMs) }}</strong>
            </div>

            <div class="metric-card">
              <span class="metric-label">Max Tick Time</span>
              <strong class="metric-value warn">{{ formatMs(stats.maxMs) }}</strong>
            </div>

            <div class="metric-card">
              <span class="metric-label">Peak Active Entities</span>
              <strong class="metric-value primary">{{ stats.peakEntities }}</strong>
            </div>

            <div class="metric-card">
              <span class="metric-label">Total Recorded Energy</span>
              <strong class="metric-value purple">{{ stats.totalEnergy.toString() }}</strong>
            </div>

            <div class="metric-card">
              <span class="metric-label">Total Compute Time</span>
              <strong class="metric-value muted">{{ formatMs(stats.totalMs) }}</strong>
            </div>
          </div>
        </section>

        <!-- TAB 3: TICK LOG -->
        <section v-else class="log-pane">
          <div class="log-header">
            <span>Tick #</span>
            <span>Entities</span>
            <span>Tick Energy</span>
            <span>Duration</span>
          </div>

          <div v-if="records.length === 0" class="empty-log">
            No ticks recorded yet. Run or step the simulation to collect statistics.
          </div>

          <div v-else class="log-list">
            <div v-for="item in records" :key="item.tick" class="log-row"
              :class="{ spike: stats.avgMs > 0 && item.durationMs > stats.avgMs * 2.5 }">
              <span class="tick-num">#{{ item.tick }}</span>
              <span class="tick-entities">{{ item.entityCount }}</span>
              <span class="tick-energy">{{ item.tickEnergy }}</span>
              <span class="tick-time">{{ formatMs(item.durationMs) }}</span>
            </div>
          </div>
        </section>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(5, 7, 12, 0.86);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 90;
}

.stats-modal {
  width: 96vw;
  height: 92vh;
  background: #0f131c;
  border: 1px solid #334155;
  border-radius: 8px;
  padding: 16px 20px;
  box-shadow: 0 24px 48px rgba(0, 0, 0, 0.8);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-bottom: 10px;
  border-bottom: 1px solid #1e293b;
  flex-shrink: 0;
}

.title-group {
  display: flex;
  align-items: center;
  gap: 16px;
}

.modal-header h3 {
  font-size: 16px;
  color: #38bdf8;
}

.tab-switch {
  display: flex;
  background: #090b10;
  border: 1px solid #1e293b;
  border-radius: 5px;
  overflow: hidden;
}

.tab-btn {
  background: transparent;
  border: none;
  color: #94a3b8;
  font-family: inherit;
  font-size: 12px;
  font-weight: bold;
  padding: 6px 14px;
  cursor: pointer;
}

.tab-btn.active {
  background: #0284c7;
  color: #ffffff;
}

.header-actions {
  display: flex;
  gap: 8px;
}

.charts-section {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sub-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  flex-shrink: 0;
}

.sub-tab-btn {
  background: #131824;
  border: 1px solid #1e293b;
  color: #94a3b8;
  font-family: inherit;
  font-size: 12px;
  padding: 5px 12px;
  border-radius: 5px;
  cursor: pointer;
}

.sub-tab-btn:hover {
  border-color: #334155;
  color: #e2e8f0;
}

.sub-tab-btn.active {
  background: rgba(2, 132, 199, 0.2);
  border-color: #38bdf8;
  color: #38bdf8;
  font-weight: bold;
}

.chart-stage {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.summary-section {
  flex: 1;
  overflow-y: auto;
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 12px;
}

.summary-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.summary-hint {
  font-size: 11px;
  color: #64748b;
  text-transform: uppercase;
  letter-spacing: 0.4px;
}

.metric-card {
  background: #131824;
  border: 1px solid #1e293b;
  border-radius: 6px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.metric-label {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: #94a3b8;
}

.metric-value {
  font-size: 20px;
  color: #e2e8f0;
}

.metric-value.primary {
  color: #38bdf8;
}

.metric-value.purple {
  color: #c084fc;
}

.metric-value.good {
  color: #34d399;
}

.metric-value.warn {
  color: #fbbf24;
}

.metric-value.muted {
  color: #94a3b8;
}

.log-pane {
  flex: 1;
  min-height: 0;
  background: #090b10;
  border: 1px solid #1e293b;
  border-radius: 6px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.log-header,
.log-row {
  display: grid;
  grid-template-columns: 110px 130px 1fr 130px;
  align-items: center;
  padding: 7px 14px;
}

.log-header {
  background: #131824;
  border-bottom: 1px solid #1e293b;
  font-size: 11px;
  text-transform: uppercase;
  color: #94a3b8;
  font-weight: bold;
  flex-shrink: 0;
}

.empty-log {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  text-align: center;
  font-size: 12px;
  color: #475569;
}

.log-list {
  flex: 1;
  overflow-y: auto;
}

.log-row {
  font-size: 12px;
  border-bottom: 1px solid rgba(30, 41, 59, 0.45);
}

.log-row:hover {
  background: #131824;
}

.log-row.spike {
  background: rgba(245, 158, 11, 0.08);
}

.tick-num {
  color: #94a3b8;
}

.tick-entities {
  color: #38bdf8;
}

.tick-energy {
  color: #c084fc;
}

.tick-time {
  color: #34d399;
  font-weight: 600;
  text-align: right;
}

.log-header span:last-child {
  text-align: right;
}

.danger {
  color: #f87171;
  border-color: #7f1d1d;
}
</style>