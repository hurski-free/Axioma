/**
 * Composable bridging declarative editor specs with AxiomaVM (JS / WASM) and LevelAnalyzer.
 */

import { ref, shallowRef, type Ref } from 'vue';
import type { TickRecord } from '../components/StatisticsModal.vue';
import { type ConditionProgress, LevelAnalyzer, type ExperimentStatus } from '../core/analyzer';
import type { LevelSpec } from '../core/analyzer/level';
import { compileWorld } from '../core/compiler';
import type { ArtifactSpec, BlockBlueprint, MacroDef } from '../core/types';
import {
  createAxiomaVM,
  preloadWasmCore,
  type IAxiomaVM,
  type RenderPoint,
  type TickEvent,
  type VMBackend,
} from '../core/vm';

export function useSimulation(
  level: Ref<LevelSpec>,
  artifacts: Ref<ArtifactSpec[]>,
  macros: Ref<MacroDef[]>,
  blueprints: Ref<BlockBlueprint[]>,
) {
  const isRunning = ref(false);
  const isLocked = ref(false);
  const tick = ref(0);
  const totalEnergy = ref('0');
  const status = ref<ExperimentStatus>('running');
  const activeLens = ref('Default');
  const backend = ref<VMBackend>('js');
  const wasmAvailable = ref(false);
  const compileError = ref<string | null>(null);
  const renderPoints = ref<RenderPoint[]>([]);
  const tickRecords = shallowRef<TickRecord[]>([]);
  const conditionProgress = ref<ConditionProgress[]>([]);

  let vm: IAxiomaVM | null = null;
  let analyzer: LevelAnalyzer | null = null;
  let rafId: number | null = null;

  preloadWasmCore().then((ok) => {
    wasmAvailable.value = ok;
  });

  function clearRecords(): void {
    tickRecords.value = [];
  }

  function syncPoints(): void {
    if (!vm) return;
    renderPoints.value = vm.projectRenderPoints();
  }

  function init(silentErrors = false): boolean {
    try {
      const world = compileWorld(
        artifacts.value,
        macros.value,
        blueprints.value,
        level.value.allowCutoff,
      );
      vm = createAxiomaVM(world, level.value.profile, backend.value);
      vm.setActiveLens(activeLens.value);

      analyzer = new LevelAnalyzer(level.value);
      compileError.value = null;
      tick.value = 0;
      totalEnergy.value = '0';
      status.value = 'running';
      tickRecords.value = new Array<TickRecord>();

      syncPoints();

      const telemetry = vm.getTelemetry();
      const initEval = analyzer.evaluate(
        0,
        0n,
        renderPoints.value,
        telemetry.slotBuffers,
        telemetry.paramNameToSlot,
        new Array<TickEvent>()
      );
      conditionProgress.value = initEval.progress;

      return true;
    } catch (err) {
      if (!silentErrors) {
        compileError.value = err instanceof Error ? err.message : String(err);
      }
      return false;
    }
  }

  function stepOnce(): void {
    if (!vm && !init()) return;
    if (!vm || !analyzer || status.value !== 'running') return;

    isLocked.value = true;

    const t0 = performance.now();
    vm.stepTick();
    const durationMs = performance.now() - t0;

    const telemetry = vm.getTelemetry();
    tickRecords.value = [
      ...tickRecords.value,
      {
        tick: telemetry.tick,
        durationMs,
        tickEnergy: telemetry.tickEnergy.toString(),
        entityCount: telemetry.entityCount,
      },
    ];

    const points = vm.projectRenderPoints();
    renderPoints.value = points;

    const evalRes = analyzer.evaluate(
      telemetry.tick,
      telemetry.totalEnergy,
      points,
      telemetry.slotBuffers,
      telemetry.paramNameToSlot,
      telemetry.events,
    );

    tick.value = evalRes.tick;
    totalEnergy.value = evalRes.totalEnergy.toString();
    status.value = evalRes.status;

    conditionProgress.value = evalRes.progress;

    if (evalRes.status !== 'running') {
      pause();
    }
  }

  function loop(): void {
    if (!isRunning.value) return;
    stepOnce();
    rafId = requestAnimationFrame(loop);
  }

  function start(): void {
    if (isRunning.value || status.value !== 'running') return;
    if (!isLocked.value && !init()) return;
    isRunning.value = true;
    isLocked.value = true;
    rafId = requestAnimationFrame(loop);
  }

  function pause(): void {
    isRunning.value = false;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function reset(): void {
    pause();
    isLocked.value = false;
    init();
  }

  function setLens(lensName: string): void {
    activeLens.value = lensName;
    if (vm) {
      vm.setActiveLens(lensName);
      syncPoints();
    }
  }

  function setBackend(nextBackend: VMBackend): void {
    backend.value = nextBackend;
    reset();
  }

  return {
    isRunning,
    isLocked,
    tick,
    totalEnergy,
    status,
    activeLens,
    backend,
    wasmAvailable,
    compileError,
    renderPoints,
    tickRecords,
    conditionProgress,
    clearRecords,
    init,
    start,
    pause,
    reset,
    stepOnce,
    setLens,
    setBackend,
  };
}
