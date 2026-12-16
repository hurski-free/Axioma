/**
 * External level evaluator observing AxiomaVM telemetry without mutating simulation state.
 */

import type { RenderPoint } from '../vm/js-vm';
import type { StateBuffer } from '../vm/stack';
import type { LevelSpec, TargetZone, VictoryCondition } from './level';

export type ExperimentStatus = 'running' | 'victory' | 'timeout';

export interface EvaluationResult {
  status: ExperimentStatus;
  tick: number;
  totalEnergy: bigint;
  conditionsMet: boolean[];
}

export class LevelAnalyzer {
  private readonly spec: LevelSpec;
  private readonly holdTicks: number[];
  private readonly triggeredOnce: boolean[];

  constructor(spec: LevelSpec) {
    this.spec = spec;
    this.holdTicks = new Array<number>(spec.conditions.length).fill(0);
    this.triggeredOnce = new Array<boolean>(spec.conditions.length).fill(false);
  }

  public reset(): void {
    this.holdTicks.fill(0);
    this.triggeredOnce.fill(false);
  }

  public evaluate(
    tick: number,
    totalEnergy: bigint,
    points: RenderPoint[],
    slotBuffers: StateBuffer[],
    paramNameToSlot: Map<string, number>
  ): EvaluationResult {
    const pointById = new Map<string, RenderPoint>();
    const indexById = new Map<string, number>();

    points.forEach((pt, idx) => {
      pointById.set(pt.id, pt);
      indexById.set(pt.id, idx);
    });

    const conditionsMet = this.spec.conditions.map((cond, idx) =>
      this.checkCondition(cond, idx, points, pointById, indexById, slotBuffers, paramNameToSlot)
    );

    const allMet = conditionsMet.length > 0 && conditionsMet.every(Boolean);

    let status: ExperimentStatus = 'running';
    if (allMet) {
      status = 'victory';
    } else if (tick >= this.spec.maxTicks) {
      status = 'timeout';
    }

    return {
      status,
      tick,
      totalEnergy,
      conditionsMet,
    };
  }

  private checkCondition(
    cond: VictoryCondition,
    condIdx: number,
    points: RenderPoint[],
    pointById: Map<string, RenderPoint>,
    indexById: Map<string, number>,
    slotBuffers: StateBuffer[],
    paramNameToSlot: Map<string, number>
  ): boolean {
    if (cond.type === 'zones_hold') {
      const candidates =
        cond.targetArtifactIds.length > 0
          ? cond.targetArtifactIds
              .map((id) => pointById.get(id))
              .filter((p): p is RenderPoint => p !== undefined)
          : points;

      let insideCount = 0;
      for (const pt of candidates) {
        if (isInsideAnyZone(pt, cond.zones)) {
          insideCount++;
        }
      }

      if (insideCount >= cond.minRequiredCount) {
        this.holdTicks[condIdx]++;
      } else {
        this.holdTicks[condIdx] = 0;
      }

      return this.holdTicks[condIdx] >= cond.holdTicks;
    }

    if (cond.type === 'proximity') {
      if (this.triggeredOnce[condIdx]) return true;

      const a = pointById.get(cond.artifactA);
      const b = pointById.get(cond.artifactB);
      if (!a || !b) return false;

      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const dz = a.z - b.z;
      const distSq = dx * dx + dy * dy + dz * dz;

      if (distSq <= cond.maxDistanceSq) {
        this.triggeredOnce[condIdx] = true;
        return true;
      }
      return false;
    }

    if (cond.type === 'param_threshold') {
      const artIdx = indexById.get(cond.artifactId);
      const slot = paramNameToSlot.get(cond.paramName);
      if (artIdx === undefined || slot === undefined) return false;

      const val = slotBuffers[slot][artIdx];
      return val >= cond.minValue;
    }

    return false;
  }
}

function isInsideAnyZone(pt: RenderPoint, zones: TargetZone[]): boolean {
  for (const z of zones) {
    const dx = pt.x - z.x;
    const dy = pt.y - z.y;
    const dz = pt.z - z.z;
    if (dx * dx + dy * dy + dz * dz <= z.radiusSq) {
      return true;
    }
  }
  return false;
}
