/**
 * Deterministic discrete-time virtual machine for Axioma universes.
 * Executes S_t -> S_{t+1} transitions, field inflow, lifecycle reactions
 * (spawn, absorb, destroy), and zero-cost render projections.
 */

import {
  type CompiledArtifact,
  type CompiledWorld,
  PROFILES,
  type ProfileConfig,
  type ProfileId,
} from '../types';
import { type EvalContext, type StateBuffer, evalBytecode } from './stack';

export interface RenderPoint {
  id: string;
  templateId: string;
  x: bigint;
  y: bigint;
  z: bigint;
  r: number;
  g: number;
  b: number;
}

export type TickEvent =
  | { type: 'spawned'; tick: number; parentId: string; spawnedId: string; templateId: string }
  | { type: 'absorbed'; tick: number; absorberId: string; absorbedId: string }
  | { type: 'destroyed'; tick: number; artifactId: string };

interface ActiveEntity {
  id: string;
  spec: CompiledArtifact;
}

interface SurvivorEntry {
  oldIdx: number;
  entity: ActiveEntity;
}

interface PendingSpawn {
  parentId: string;
  template: CompiledArtifact;
  initialSlots: Map<number, bigint>;
}

export class AxiomaVM {
  private readonly profile: ProfileConfig;
  private readonly world: CompiledWorld;

  private entities: Array<ActiveEntity> = [];
  private currBuf: StateBuffer = [];
  private nextBuf: StateBuffer = [];
  private readonly stack: Array<bigint> = new Array<bigint>(64).fill(0n);

  private tick = 0;
  private totalEnergy = 0n;
  private spawnCounter = 0;
  private activeLensName = 'Default';
  private events: Array<TickEvent> = [];

  constructor(world: CompiledWorld, profileId: ProfileId = 'Axioma_32_64') {
    this.world = world;
    this.profile = PROFILES[profileId];
    this.reset();
  }

  private allocateBuffer(entityCount: number): StateBuffer {
    const totalCells = Math.max(1, this.world.totalSlots * entityCount);
    if (this.profile.storageBits <= 64) {
      return new BigInt64Array(totalCells);
    }
    return new Array<bigint>(totalCells).fill(0n);
  }

  public reset(): void {
    this.tick = 0;
    this.totalEnergy = 0n;
    this.spawnCounter = 0;
    this.events = [];

    this.entities = this.world.artifacts.map((spec) => ({
      id: spec.id,
      spec,
    }));

    const n = this.entities.length;
    this.currBuf = this.allocateBuffer(n);
    this.nextBuf = this.allocateBuffer(n);

    for (let i = 0; i !== n; i++) {
      const spec = this.entities[i].spec;
      for (const [slot, val] of spec.initialValues) {
        this.currBuf[slot * n + i] = this.clampStorage(val);
      }
    }
  }

  public setActiveLens(lensName: string): void {
    this.activeLensName = lensName;
  }

  private clampStorage(val: bigint): bigint {
    if (val > this.profile.maxVal) return this.profile.maxVal;
    if (val < this.profile.minVal) return this.profile.minVal;
    return val;
  }

  private createContext(targetIdx: number, sourceIdx = -1, readFromCurr = false): EvalContext {
    return {
      constants: this.world.constants,
      currBuf: readFromCurr ? this.nextBuf : this.currBuf,
      nextBuf: this.nextBuf,
      artifactCount: this.entities.length,
      targetIdx,
      sourceIdx,
      profile: this.profile,
      stack: this.stack,
    };
  }

  public stepTick(): void {
    const n = this.entities.length;
    let tickEnergy = 0n;
    this.events = [];

    // 1. Internal parameter evolution (top-down priority order)
    for (let i = 0; i !== n; i++) {
      const spec = this.entities[i].spec;
      const ctx = this.createContext(i);

      for (const step of spec.steps) {
        const result = evalBytecode(step.bytecode, ctx);
        this.nextBuf[step.slotIndex * n + i] = this.clampStorage(result);
        tickEnergy += BigInt(step.opsCount + 1);
      }
    }

    // 2. External field inflow reduction into receiver parameters
    for (let src = 0; src !== n; src++) {
      const srcSpec = this.entities[src].spec;
      if (srcSpec.fields.length === 0) continue;

      for (const field of srcSpec.fields) {
        const targetSlot = this.world.paramNameToSlot.get(field.targetParamName);
        if (targetSlot === undefined) continue;

        for (let dst = 0; dst !== n; dst++) {
          if (src === dst) continue;
          if (!this.entities[dst].spec.ownedSlots.has(targetSlot)) continue;

          const ctx = this.createContext(dst, src);

          if (field.cutoffBytecode && field.cutoffThreshold !== undefined) {
            const metric = evalBytecode(field.cutoffBytecode, ctx);
            if (metric > field.cutoffThreshold) continue;
          }

          const delta = evalBytecode(field.bytecode, ctx);
          const cellIdx = targetSlot * n + dst;
          this.nextBuf[cellIdx] = this.clampStorage(this.nextBuf[cellIdx] + delta);
          tickEnergy += BigInt(field.opsCount + 2);
        }
      }
    }

    // 3. Swap double buffers (S_{t+1} becomes S_t)
    const temp = this.currBuf;
    this.currBuf = this.nextBuf;
    this.nextBuf = temp;

    this.tick++;

    // 4. Lifecycle reactions (absorbs, spawns, destroys) evaluated over new S_t
    tickEnergy += this.processLifecycle();

    this.totalEnergy += tickEnergy;
  }

  private processLifecycle(): bigint {
    const n = this.entities.length;
    if (n === 0) return 0n;

    let energyCost = 0n;
    const deadIndices = new Set<number>();
    const pendingSpawns: Array<PendingSpawn> = [];

    const buildSpawnPayload = (
      parentIdx: number,
      otherIdx: number,
      templateId: string,
      initBytecode: Map<number, Array<number>>
    ): PendingSpawn | null => {
      const tpl = this.world.templates.get(templateId);
      if (!tpl) return null;

      const initialSlots = new Map<number, bigint>(tpl.initialValues);
      const ctx = this.createContext(parentIdx, otherIdx);

      for (const [slot, code] of initBytecode) {
        initialSlots.set(slot, this.clampStorage(evalBytecode(code, ctx)));
      }

      return {
        parentId: this.entities[parentIdx].id,
        template: tpl,
        initialSlots,
      };
    };

    // 4a. Pairwise absorptions & collisions
    for (let selfIdx = 0; selfIdx !== n; selfIdx++) {
      if (deadIndices.has(selfIdx)) continue;
      const selfEntity = this.entities[selfIdx];
      if (selfEntity.spec.lifecycle.absorbs.length === 0) continue;

      for (const rule of selfEntity.spec.lifecycle.absorbs) {
        if (deadIndices.has(selfIdx)) break;

        for (let targetIdx = 0; targetIdx !== n; targetIdx++) {
          if (selfIdx === targetIdx || deadIndices.has(targetIdx)) continue;

          const targetEntity = this.entities[targetIdx];

          let hasAllParams = true;
          for (const reqSlot of rule.requiredTargetSlots) {
            if (!targetEntity.spec.ownedSlots.has(reqSlot)) {
              hasAllParams = false;
              break;
            }
          }
          if (!hasAllParams) continue;

          const ctx = this.createContext(selfIdx, targetIdx);
          const trigger = evalBytecode(rule.conditionBytecode, ctx);
          energyCost += BigInt(rule.opsCount + 1);

          if (trigger > 0n) {
            deadIndices.add(targetIdx);
            this.events.push({
              type: 'absorbed',
              tick: this.tick,
              absorberId: selfEntity.id,
              absorbedId: targetEntity.id,
            });
            this.events.push({
              type: 'destroyed',
              tick: this.tick,
              artifactId: targetEntity.id,
            });

            if (!rule.destroySelf) {
              for (const [slot, effCode] of rule.absorberEffects) {
                if (selfEntity.spec.ownedSlots.has(slot)) {
                  const updated = evalBytecode(effCode, ctx);
                  this.currBuf[slot * n + selfIdx] = this.clampStorage(updated);
                }
              }
            }

            for (const sp of rule.spawns) {
              const item = buildSpawnPayload(selfIdx, targetIdx, sp.templateId, sp.initBytecode);
              if (item) {
                pendingSpawns.push(item);
                energyCost += 5n;
              }
            }

            if (rule.destroySelf) {
              deadIndices.add(selfIdx);
              this.events.push({
                type: 'destroyed',
                tick: this.tick,
                artifactId: selfEntity.id,
              });
              break;
            }
          }
        }
      }
    }

    // 4b. Single-entity spawns (emission / decay / division)
    for (let i = 0; i !== n; i++) {
      if (deadIndices.has(i)) continue;
      const entity = this.entities[i];
      if (entity.spec.lifecycle.spawns.length === 0) continue;

      const ctx = this.createContext(i);
      for (const rule of entity.spec.lifecycle.spawns) {
        const trigger = evalBytecode(rule.conditionBytecode, ctx);
        energyCost += BigInt(rule.opsCount + 1);

        if (trigger > 0n) {
          for (const payload of rule.payloads) {
            const item = buildSpawnPayload(i, -1, payload.templateId, payload.initBytecode);
            if (item) {
              pendingSpawns.push(item);
              energyCost += 5n;
            }
          }
        }
      }
    }

    // 4c. Single-entity self-destruction
    for (let i = 0; i !== n; i++) {
      if (deadIndices.has(i)) continue;
      const entity = this.entities[i];
      if (entity.spec.lifecycle.destroys.length === 0) continue;

      const ctx = this.createContext(i);
      for (const rule of entity.spec.lifecycle.destroys) {
        const trigger = evalBytecode(rule.conditionBytecode, ctx);
        energyCost += BigInt(rule.opsCount + 1);

        if (trigger > 0n) {
          deadIndices.add(i);
          this.events.push({
            type: 'destroyed',
            tick: this.tick,
            artifactId: entity.id,
          });
          break;
        }
      }
    }

    // 5. Rebuild SoA buffers if entity count or composition changed
    if (deadIndices.size > 0 || pendingSpawns.length > 0) {
      const survivors: Array<SurvivorEntry> = [];
      for (let i = 0; i !== n; i++) {
        if (!deadIndices.has(i)) {
          survivors.push({ oldIdx: i, entity: this.entities[i] });
        }
      }

      const nextCount = survivors.length + pendingSpawns.length;
      const rebuiltCurr = this.allocateBuffer(nextCount);
      const rebuiltNext = this.allocateBuffer(nextCount);
      const nextEntities: Array<ActiveEntity> = [];

      for (let newIdx = 0; newIdx !== survivors.length; newIdx++) {
        const { oldIdx, entity } = survivors[newIdx];
        nextEntities.push(entity);
        for (let slot = 0; slot !== this.world.totalSlots; slot++) {
          rebuiltCurr[slot * nextCount + newIdx] = this.currBuf[slot * n + oldIdx];
        }
      }

      for (let sIdx = 0; sIdx !== pendingSpawns.length; sIdx++) {
        const spawn = pendingSpawns[sIdx];
        const newIdx = survivors.length + sIdx;
        this.spawnCounter++;
        const spawnedId = spawn.template.id + '_' + this.spawnCounter;

        nextEntities.push({ id: spawnedId, spec: spawn.template });
        for (const [slot, val] of spawn.initialSlots) {
          rebuiltCurr[slot * nextCount + newIdx] = val;
        }

        this.events.push({
          type: 'spawned',
          tick: this.tick,
          parentId: spawn.parentId,
          spawnedId,
          templateId: spawn.template.id,
        });
      }

      this.entities = nextEntities;
      this.currBuf = rebuiltCurr;
      this.nextBuf = rebuiltNext;
    }

    return energyCost;
  }

  public projectRenderPoints(): Array<RenderPoint> {
    const points: Array<RenderPoint> = [];

    for (let i = 0; i !== this.entities.length; i++) {
      const entity = this.entities[i];
      const ctx = this.createContext(i);

      const x = evalBytecode(entity.spec.posBytecode.x, ctx);
      const y = evalBytecode(entity.spec.posBytecode.y, ctx);
      const z = evalBytecode(entity.spec.posBytecode.z, ctx);

      const lens =
        entity.spec.lenses.find((l) => l.name === this.activeLensName) ?? entity.spec.lenses[0];

      const r = clampColorByte(evalBytecode(lens.r, ctx));
      const g = clampColorByte(evalBytecode(lens.g, ctx));
      const b = clampColorByte(evalBytecode(lens.b, ctx));

      points.push({ id: entity.id, templateId: entity.spec.templateId, x, y, z, r, g, b });
    }

    return points;
  }

  public getTelemetry() {
    return {
      tick: this.tick,
      totalEnergy: this.totalEnergy,
      artifactCount: this.entities.length,
      buffer: this.currBuf,
      paramNameToSlot: this.world.paramNameToSlot,
      events: this.events,
    };
  }
}

function clampColorByte(val: bigint): number {
  if (val <= 0n) return 0;
  if (val >= 255n) return 255;
  return Number(val);
}
