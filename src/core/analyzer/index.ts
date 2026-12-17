/**
 * External level evaluator observing AxiomaVM parameter telemetry and events
 * without mutating simulation state.
 */

import type { RenderPoint, TickEvent } from '../vm';
import type { StateBuffer } from '../vm/stack';
import type { LevelSpec, VictoryCondition } from './level';

export type ExperimentStatus = 'running' | 'victory' | 'timeout';

export interface ConditionProgress {
  label: string;
  met: boolean;
  currentText: string;
  targetText: string;
  ratio: number; // 0..1
}

export interface EvaluationResult {
  status: ExperimentStatus;
  tick: number;
  totalEnergy: bigint;
  conditionsMet: boolean[];
  progress: ConditionProgress[];
}

interface OscillationTracker {
  lastSide: -1 | 0 | 1; // -1 below pivot, +1 above pivot, 0 uninitialized
  halfCrossings: number;
}

export class LevelAnalyzer {
  private readonly spec: LevelSpec;
  private readonly holdTicks: number[];
  private readonly eventCounters: number[];
  private readonly initialParamValues: Array<bigint | null>;
  private readonly oscTrackers: OscillationTracker[];

  constructor(spec: LevelSpec) {
    this.spec = spec;
    const len = spec.conditions.length;
    this.holdTicks = new Array<number>(len).fill(0);
    this.eventCounters = new Array<number>(len).fill(0);
    this.initialParamValues = new Array<bigint | null>(len).fill(null);
    this.oscTrackers = Array.from({ length: len }, () => ({
      lastSide: 0,
      halfCrossings: 0,
    }));
  }

  public reset(): void {
    this.holdTicks.fill(0);
    this.eventCounters.fill(0);
    this.initialParamValues.fill(null);
    for (let i = 0; i !== this.oscTrackers.length; i++) {
      this.oscTrackers[i].lastSide = 0;
      this.oscTrackers[i].halfCrossings = 0;
    }
  }

  public evaluate(
    tick: number,
    totalEnergy: bigint,
    points: RenderPoint[],
    slotBuffers: StateBuffer[],
    paramNameToSlot: Map<string, number>,
    events: TickEvent[] = []
  ): EvaluationResult {
    const indexById = new Map<string, number>();
    for (let i = 0; i !== points.length; i++) {
      indexById.set(points[i].id, i);
    }

    const progress = this.spec.conditions.map((cond, idx) =>
      this.evaluateCondition(
        cond,
        idx,
        totalEnergy,
        points,
        indexById,
        slotBuffers,
        paramNameToSlot,
        events
      )
    );

    const conditionsMet = progress.map((p) => p.met);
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
      progress,
    };
  }

    private readParam(
    artifactId: string,
    paramName: string,
    indexById: Map<string, number>,
    slotBuffers: StateBuffer[],
    paramNameToSlot: Map<string, number>
  ): bigint | null {
    const artIdx = indexById.get(artifactId);
    const slot = paramNameToSlot.get(paramName);
    if (artIdx === undefined || slot === undefined) return null;
    const col = slotBuffers[slot];
    if (!col || artIdx >= col.length) return null;
    return col[artIdx];
  }

  private evaluateCondition(
    cond: VictoryCondition,
    condIdx: number,
    totalEnergy: bigint,
    points: RenderPoint[],
    indexById: Map<string, number>,
    slotBuffers: StateBuffer[],
    paramNameToSlot: Map<string, number>,
    events: TickEvent[]
  ): ConditionProgress {
    if (cond.type === 'param_threshold') {
      const val = this.readParam(
        cond.artifactId,
        cond.paramName,
        indexById,
        slotBuffers,
        paramNameToSlot
      );
      const label = cond.label ?? `${cond.artifactId}.${cond.paramName} >= ${cond.minValue}`;
      if (val === null) {
        return { label, met: false, currentText: 'N/A', targetText: String(cond.minValue), ratio: 0 };
      }
      const met = val >= cond.minValue;
      const ratio =
        cond.minValue <= 0n
          ? met
            ? 1
            : 0
          : Math.max(0, Math.min(1, Number(val) / Number(cond.minValue)));
      return {
        label,
        met,
        currentText: String(val),
        targetText: String(cond.minValue),
        ratio: met ? 1 : ratio,
      };
    }

    if (cond.type === 'param_range_hold') {
      const val = this.readParam(
        cond.artifactId,
        cond.paramName,
        indexById,
        slotBuffers,
        paramNameToSlot
      );
      const label =
        cond.label ??
        `Hold ${cond.artifactId}.${cond.paramName} in [${cond.minValue}..${cond.maxValue}]`;

      if (val !== null && val >= cond.minValue && cond.maxValue >= val) {
        this.holdTicks[condIdx]++;
      } else {
        this.holdTicks[condIdx] = 0;
      }

      const held = this.holdTicks[condIdx];
      const met = held >= cond.holdTicks;
      const ratio = cond.holdTicks > 0 ? Math.min(1, held / cond.holdTicks) : 1;

      return {
        label,
        met,
        currentText: `${held}/${cond.holdTicks} t (val: ${val ?? 'N/A'})`,
        targetText: `${cond.holdTicks} t`,
        ratio,
      };
    }

    if (cond.type === 'oscillation') {
      const val = this.readParam(
        cond.artifactId,
        cond.paramName,
        indexById,
        slotBuffers,
        paramNameToSlot
      );
      const label =
        cond.label ??
        `Oscillate ${cond.artifactId}.${cond.paramName} across ${cond.pivotValue}`;

      const tracker = this.oscTrackers[condIdx];
      if (val !== null && val !== cond.pivotValue) {
        const side: -1 | 1 = val > cond.pivotValue ? 1 : -1;
        if (tracker.lastSide !== 0 && tracker.lastSide !== side) {
          tracker.halfCrossings++;
        }
        tracker.lastSide = side;
      }

      const cycles = Math.floor(tracker.halfCrossings / 2);
      const met = cycles >= cond.minCycles;
      const ratio = cond.minCycles > 0 ? Math.min(1, cycles / cond.minCycles) : 1;

      return {
        label,
        met,
        currentText: `${cycles}/${cond.minCycles} cycles`,
        targetText: `${cond.minCycles} cycles`,
        ratio,
      };
    }

    if (cond.type === 'param_delta') {
      const val = this.readParam(
        cond.artifactId,
        cond.paramName,
        indexById,
        slotBuffers,
        paramNameToSlot
      );
      const label =
        cond.label ?? `Change ${cond.artifactId}.${cond.paramName} by >= ${cond.minAbsDelta}`;

      if (val === null) {
        return { label, met: false, currentText: 'N/A', targetText: String(cond.minAbsDelta), ratio: 0 };
      }

      if (this.initialParamValues[condIdx] === null) {
        this.initialParamValues[condIdx] = val;
      }

      const diff = val - this.initialParamValues[condIdx]!;
      const absDiff = diff >= 0n ? diff : -diff;
      const met = absDiff >= cond.minAbsDelta;
      const ratio =
        cond.minAbsDelta > 0n
          ? Math.min(1, Number(absDiff) / Number(cond.minAbsDelta))
          : 1;

      return {
        label,
        met,
        currentText: `Δ ${absDiff}`,
        targetText: `Δ ${cond.minAbsDelta}`,
        ratio: met ? 1 : ratio,
      };
    }

    if (cond.type === 'event_count') {
      for (let i = 0; i !== events.length; i++) {
        const ev = events[i];
        if (ev.type !== cond.eventType) continue;

        if (ev.type === 'spawned') {
          if (cond.templateId && ev.templateId !== cond.templateId) continue;
          if (cond.actorId && ev.parentId !== cond.actorId) continue;
        } else if (ev.type === 'absorbed') {
          if (cond.actorId && ev.absorberId !== cond.actorId) continue;
        } else if (ev.type === 'destroyed') {
          if (cond.actorId && ev.artifactId !== cond.actorId) continue;
        }

        this.eventCounters[condIdx]++;
      }

      const current = this.eventCounters[condIdx];
      const met = current >= cond.minCount;
      const ratio = cond.minCount > 0 ? Math.min(1, current / cond.minCount) : 1;
      const label = cond.label ?? `Events (${cond.eventType}) >= ${cond.minCount}`;

      return {
        label,
        met,
        currentText: `${current}/${cond.minCount}`,
        targetText: String(cond.minCount),
        ratio,
      };
    }

    if (cond.type === 'entity_count') {
      let count = 0;
      if (cond.templateId) {
        for (let i = 0; i !== points.length; i++) {
          if (points[i].templateId === cond.templateId) count++;
        }
      } else {
        count = points.length;
      }

      const aboveMin = count >= cond.minCount;
      const belowMax = cond.maxCount === undefined || cond.maxCount >= count;

      if (aboveMin && belowMax) {
        this.holdTicks[condIdx]++;
      } else {
        this.holdTicks[condIdx] = 0;
      }

      const held = this.holdTicks[condIdx];
      const met = held >= cond.holdTicks;
      const ratio = cond.holdTicks > 0 ? Math.min(1, held / cond.holdTicks) : 1;
      const label =
        cond.label ??
        `Population (${cond.templateId ?? 'All'}) in [${cond.minCount}..${cond.maxCount ?? '∞'}]`;

      return {
        label,
        met,
        currentText: `${held}/${cond.holdTicks} t (pop: ${count})`,
        targetText: `${cond.holdTicks} t`,
        ratio,
      };
    }

    // max_energy
    const met = cond.maxTotalEnergy >= totalEnergy;
    const label = cond.label ?? `Action Energy <= ${cond.maxTotalEnergy}`;
    return {
      label,
      met,
      currentText: String(totalEnergy),
      targetText: `<= ${cond.maxTotalEnergy}`,
      ratio: met ? 1 : 0,
    };
  }
}
