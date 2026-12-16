/**
 * Composable bridging declarative editor specs with AxiomaVM and LevelAnalyzer.
 */

import { ref, type Ref } from 'vue';
import { LevelAnalyzer, type ExperimentStatus } from '../core/analyzer';
import type { LevelSpec } from '../core/analyzer/level';
import { compileWorld } from '../core/compiler';
import type { ArtifactSpec, BlockBlueprint, MacroDef } from '../core/types';
import { AxiomaVM, type RenderPoint } from '../core/vm';

export function useSimulation(
  level: Ref<LevelSpec>,
  artifacts: Ref<Array<ArtifactSpec>>,
  macros: Ref<Array<MacroDef>>,
  blueprints: Ref<Array<BlockBlueprint>>,
) {
  const isRunning = ref(false);
  const isLocked = ref(false);
  const tick = ref(0);
  const totalEnergy = ref('0');
  const status = ref<ExperimentStatus>('running');
  const activeLens = ref('Default');
  const compileError = ref<string | null>(null);
  const renderPoints = ref<RenderPoint[]>([]);

  let vm: AxiomaVM | null = null;
  let analyzer: LevelAnalyzer | null = null;
  let rafId: number | null = null;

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
      vm = new AxiomaVM(world, level.value.profile);
      vm.setActiveLens(activeLens.value);

      analyzer = new LevelAnalyzer(level.value);
      compileError.value = null;
      tick.value = 0;
      totalEnergy.value = '0';
      status.value = 'running';
      syncPoints();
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
    vm.stepTick();

    const telemetry = vm.getTelemetry();
    const points = vm.projectRenderPoints();
    renderPoints.value = points;

    const evalRes = analyzer.evaluate(
      telemetry.tick,
      telemetry.totalEnergy,
      points,
      telemetry.buffer,
      telemetry.paramNameToSlot
    );

    tick.value = evalRes.tick;
    totalEnergy.value = evalRes.totalEnergy.toString();
    status.value = evalRes.status;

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
    if (isRunning.value) return;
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

  return {
    isRunning,
    isLocked,
    tick,
    totalEnergy,
    status,
    activeLens,
    compileError,
    renderPoints,
    init,
    start,
    pause,
    reset,
    stepOnce,
    setLens,
  };
}
