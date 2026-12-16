/**
 * Deterministic discrete-time virtual machine for Axioma universes.
 * Uses pre-allocated per-slot SoA memory pools and deterministic reverse Swap & Pop.
 */

import type { IAxiomaVM, RenderPoint, TickEvent, VMBackend, VMTelemetry } from './types';

import {
  type CompiledArtifact,
  type CompiledWorld,
  PROFILES,
  type ProfileConfig,
  type ProfileId,
} from '../types';
import { type EvalContext, type StateBuffer, evalBytecode } from './stack';

const INITIAL_POOL_CAPACITY = 16384;

interface ActiveEntity {
  id: string;
  spec: CompiledArtifact;
}

interface PendingSpawn {
  parentId: string;
  template: CompiledArtifact;
  initialSlots: Map<number, bigint>;
}

export class JsAxiomaVM implements IAxiomaVM {
  public readonly backend: VMBackend = 'js';

  private readonly profile: ProfileConfig;
  private readonly world: CompiledWorld;

  private entities: ActiveEntity[] = [];
  private capacity = 0;
  private currSlots: StateBuffer[] = [];
  private nextSlots: StateBuffer[] = [];
  private workingSlots: StateBuffer[] = [];

  private readonly stack: bigint[] = new Array<bigint>(64).fill(0n);
  private readonly sharedCtx: EvalContext;

  private tick = 0;
  private totalEnergy = 0n;
  private lastTickEnergy = 0n;
  private spawnCounter = 0;
  private activeLensName = 'Default';
  private events: TickEvent[] = [];

  constructor(world: CompiledWorld, profileId: ProfileId = 'Axioma_32_64') {
    this.world = world;
    this.profile = PROFILES[profileId];
    this.sharedCtx = {
      constants: this.world.constants,
      currSlots: this.currSlots,
      nextSlots: this.nextSlots,
      targetIdx: 0,
      sourceIdx: -1,
      profile: this.profile,
      stack: this.stack,
    };
    this.reset();
  }

  private createSlotBank(cap: number): StateBuffer[] {
    const slotCount = Math.max(1, this.world.totalSlots);
    const bank: StateBuffer[] = new Array<StateBuffer>(slotCount);
    const useTyped = this.profile.storageBits <= 64;

    for (let s = 0; s < slotCount; s++) {
      bank[s] = useTyped ? new BigInt64Array(cap) : new Array<bigint>(cap).fill(0n);
    }
    return bank;
  }

  private ensureCapacity(requiredCount: number): void {
    if (requiredCount <= this.capacity) return;

    let nextCap = Math.max(INITIAL_POOL_CAPACITY, this.capacity * 2);
    while (nextCap < requiredCount) {
      nextCap *= 2;
    }

    const nextCurr = this.createSlotBank(nextCap);
    const nextNext = this.createSlotBank(nextCap);
    const nextWork = this.createSlotBank(nextCap);

    const activeCount = this.entities.length;
    for (let s = 0; s < this.currSlots.length; s++) {
      const oldArr = this.currSlots[s];
      const newArr = nextCurr[s];
      if (oldArr instanceof BigInt64Array && newArr instanceof BigInt64Array) {
        newArr.set(oldArr.subarray(0, activeCount));
      } else {
        for (let i = 0; i < activeCount; i++) {
          newArr[i] = oldArr[i];
        }
      }
    }

    this.capacity = nextCap;
    this.currSlots = nextCurr;
    this.nextSlots = nextNext;
    this.workingSlots = nextWork;
  }

  public reset(): void {
    this.tick = 0;
    this.totalEnergy = 0n;
    this.lastTickEnergy = 0n;
    this.spawnCounter = 0;
    this.events = [];

    const initialCount = this.world.artifacts.length;
    const targetCap = Math.max(INITIAL_POOL_CAPACITY, initialCount * 2);

    if (this.capacity < targetCap || this.currSlots.length === 0) {
      this.capacity = targetCap;
      this.currSlots = this.createSlotBank(targetCap);
      this.nextSlots = this.createSlotBank(targetCap);
      this.workingSlots = this.createSlotBank(targetCap);
    } else {
      for (let s = 0; s < this.currSlots.length; s++) {
        this.currSlots[s].fill(0n, 0, initialCount);
        this.nextSlots[s].fill(0n, 0, initialCount);
      }
    }

    this.entities = this.world.artifacts.map((spec) => ({
      id: spec.id,
      spec,
    }));

    for (let i = 0; i !== initialCount; i++) {
      const spec = this.entities[i].spec;
      for (const [slot, val] of spec.initialValues) {
        this.currSlots[slot][i] = this.clampStorage(val);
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

  public stepTick(): void {
    const entities = this.entities;
    const n = entities.length;
    let tickEnergy = 0n;
    this.events = [];

    const ctx = this.sharedCtx;
    ctx.currSlots = this.currSlots;
    ctx.nextSlots = this.nextSlots;
    ctx.sourceIdx = -1;

    // 1. Internal parameter evolution (top-down priority order)
    for (let i = 0; i !== n; i++) {
      const steps = entities[i].spec.steps;
      ctx.targetIdx = i;

      for (let s = 0; s !== steps.length; s++) {
        const step = steps[s];
        const result = evalBytecode(step.bytecode, ctx);
        this.nextSlots[step.slotIndex][i] = this.clampStorage(result);
        tickEnergy += BigInt(step.opsCount + 1);
      }
    }

    // 2. External field inflow reduction into receiver parameters
    let hasAnyFields = false;
    for (let i = 0; i !== n; i++) {
      if (entities[i].spec.fields.length > 0) {
        hasAnyFields = true;
        break;
      }
    }

    if (hasAnyFields) {
      const receiversBySlot = new Map<number, number[]>();

      for (let src = 0; src !== n; src++) {
        const fields = entities[src].spec.fields;
        if (fields.length === 0) continue;

        ctx.sourceIdx = src;

        for (let f = 0; f !== fields.length; f++) {
          const field = fields[f];
          const targetSlot = field.targetSlot;

          let receivers = receiversBySlot.get(targetSlot);
          if (!receivers) {
            receivers = [];
            for (let d = 0; d !== n; d++) {
              if (entities[d].spec.ownedSlots.has(targetSlot)) {
                receivers.push(d);
              }
            }
            receiversBySlot.set(targetSlot, receivers);
          }

          const hasCutoff =
            field.cutoffBytecode !== undefined && field.cutoffThreshold !== undefined;
          const targetArr = this.nextSlots[targetSlot];

          for (let r = 0; r !== receivers.length; r++) {
            const dst = receivers[r];
            if (src === dst) continue;

            ctx.targetIdx = dst;

            if (hasCutoff) {
              const metric = evalBytecode(field.cutoffBytecode!, ctx);
              if (metric > field.cutoffThreshold!) continue;
            }

            const delta = evalBytecode(field.bytecode, ctx);
            targetArr[dst] = this.clampStorage(targetArr[dst] + delta);
            tickEnergy += BigInt(field.opsCount + 2);
          }
        }
      }
    }

    // 3. Swap double buffers (S_{t+1} becomes S_t)
    const temp = this.currSlots;
    this.currSlots = this.nextSlots;
    this.nextSlots = temp;

    this.tick++;

    // 4. Lifecycle reactions (absorbs, spawns, destroys) + deterministic Swap & Pop
    tickEnergy += this.processLifecycle();

    this.lastTickEnergy = tickEnergy;
    this.totalEnergy += tickEnergy;
  }

  private copyActiveToWorking(n: number): void {
    for (let s = 0; s < this.currSlots.length; s++) {
      const src = this.currSlots[s];
      const dst = this.workingSlots[s];
      if (src instanceof BigInt64Array && dst instanceof BigInt64Array) {
        dst.set(src.subarray(0, n));
      } else {
        for (let i = 0; i < n; i++) {
          dst[i] = src[i];
        }
      }
    }
  }

  private processLifecycle(): bigint {
    const entities = this.entities;
    const n = entities.length;
    if (n === 0) return 0n;

    let energyCost = 0n;
    const deadFlags = new Uint8Array(n);
    const deadIndices: number[] = [];
    const pendingSpawns: PendingSpawn[] = [];

    const markDead = (idx: number, artifactId: string): void => {
      if (deadFlags[idx]) return;
      deadFlags[idx] = 1;
      deadIndices.push(idx);
      this.events.push({
        type: 'destroyed',
        tick: this.tick,
        artifactId,
      });
    };

    let hasAnyAbsorbs = false;
    for (let i = 0; i !== n; i++) {
      if (entities[i].spec.lifecycle.absorbs.length > 0) {
        hasAnyAbsorbs = true;
        break;
      }
    }

    const ctx = this.sharedCtx;
    ctx.currSlots = this.currSlots;
    ctx.nextSlots = this.nextSlots;

    const buildSpawnPayload = (
      parentIdx: number,
      otherIdx: number,
      templateId: string,
      initBytecode: Map<number, number[]>
    ): PendingSpawn | null => {
      const tpl = this.world.templates.get(templateId);
      if (!tpl) return null;

      const initialSlots = new Map<number, bigint>(tpl.initialValues);
      if (initBytecode.size > 0) {
        ctx.currSlots = this.currSlots;
        if (otherIdx >= 0) {
          ctx.targetIdx = otherIdx;
          ctx.sourceIdx = parentIdx;
        } else {
          ctx.targetIdx = parentIdx;
          ctx.sourceIdx = -1;
        }

        for (const [slot, code] of initBytecode) {
          initialSlots.set(slot, this.clampStorage(evalBytecode(code, ctx)));
        }
      }

      return {
        parentId: entities[parentIdx].id,
        template: tpl,
        initialSlots,
      };
    };

    // 4a. Pairwise absorptions & collisions
    if (hasAnyAbsorbs) {
      this.copyActiveToWorking(n);
      const entitiesBySlot = new Map<number, number[]>();

      const getEntitiesWithSlot = (slot: number): number[] => {
        let list = entitiesBySlot.get(slot);
        if (!list) {
          list = [];
          for (let idx = 0; idx !== n; idx++) {
            if (entities[idx].spec.ownedSlots.has(slot)) {
              list.push(idx);
            }
          }
          entitiesBySlot.set(slot, list);
        }
        return list;
      };

      for (let selfIdx = 0; selfIdx !== n; selfIdx++) {
        if (deadFlags[selfIdx]) continue;
        const selfEntity = entities[selfIdx];
        const absorbs = selfEntity.spec.lifecycle.absorbs;
        if (absorbs.length === 0) continue;

        for (let rIdx = 0; rIdx !== absorbs.length; rIdx++) {
          if (deadFlags[selfIdx]) break;
          const rule = absorbs[rIdx];
          const reqSlots = rule.requiredTargetSlots;

          let candidates: number[] | null = null;
          if (reqSlots.length > 0) {
            candidates = getEntitiesWithSlot(reqSlots[0]);
            for (let s = 1; s < reqSlots.length; s++) {
              const bucket = getEntitiesWithSlot(reqSlots[s]);
              if (bucket.length < candidates.length) {
                candidates = bucket;
              }
            }
          }

          const candidateCount = candidates ? candidates.length : n;

          for (let c = 0; c !== candidateCount; c++) {
            const targetIdx = candidates ? candidates[c] : c;
            if (selfIdx === targetIdx || deadFlags[targetIdx]) continue;

            const targetEntity = entities[targetIdx];

            if (reqSlots.length > 1) {
              let hasAllParams = true;
              for (let s = 0; s < reqSlots.length; s++) {
                if (!targetEntity.spec.ownedSlots.has(reqSlots[s])) {
                  hasAllParams = false;
                  break;
                }
              }
              if (!hasAllParams) continue;
            }

            ctx.currSlots = this.currSlots;
            ctx.targetIdx = targetIdx;
            ctx.sourceIdx = selfIdx;

            const trigger = evalBytecode(rule.conditionBytecode, ctx);
            energyCost += BigInt(rule.opsCount + 1);

            if (trigger > 0n) {
              this.events.push({
                type: 'absorbed',
                tick: this.tick,
                absorberId: selfEntity.id,
                absorbedId: targetEntity.id,
              });
              markDead(targetIdx, targetEntity.id);

              if (!rule.destroySelf && rule.absorberEffects.size > 0) {
                ctx.currSlots = this.workingSlots;
                const collisionUpdates: Array<[number, bigint]> = [];

                for (const [slot, effCode] of rule.absorberEffects) {
                  if (selfEntity.spec.ownedSlots.has(slot)) {
                    const updated = evalBytecode(effCode, ctx);
                    collisionUpdates.push([slot, this.clampStorage(updated)]);
                  }
                }

                for (let u = 0; u !== collisionUpdates.length; u++) {
                  const [slot, val] = collisionUpdates[u];
                  this.workingSlots[slot][selfIdx] = val;
                }
              }

              for (let spIdx = 0; spIdx !== rule.spawns.length; spIdx++) {
                const sp = rule.spawns[spIdx];
                const item = buildSpawnPayload(selfIdx, targetIdx, sp.templateId, sp.initBytecode);
                if (item) {
                  pendingSpawns.push(item);
                  energyCost += 5n;
                }
              }

              if (rule.destroySelf) {
                markDead(selfIdx, selfEntity.id);
                break;
              }
            }
          }
        }
      }

      // Swap workingSlots into currSlots without allocating
      const swapWork = this.currSlots;
      this.currSlots = this.workingSlots;
      this.workingSlots = swapWork;
    }

    // 4b. Single-entity spawns (emission / decay / division)
    ctx.currSlots = this.currSlots;
    ctx.sourceIdx = -1;

    for (let i = 0; i !== n; i++) {
      if (deadFlags[i]) continue;
      const spawns = entities[i].spec.lifecycle.spawns;
      if (spawns.length === 0) continue;

      ctx.targetIdx = i;
      for (let rIdx = 0; rIdx !== spawns.length; rIdx++) {
        const rule = spawns[rIdx];
        const trigger = evalBytecode(rule.conditionBytecode, ctx);
        energyCost += BigInt(rule.opsCount + 1);

        if (trigger > 0n) {
          for (let pIdx = 0; pIdx !== rule.payloads.length; pIdx++) {
            const payload = rule.payloads[pIdx];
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
    ctx.currSlots = this.currSlots;
    ctx.sourceIdx = -1;

    for (let i = 0; i !== n; i++) {
      if (deadFlags[i]) continue;
      const destroys = entities[i].spec.lifecycle.destroys;
      if (destroys.length === 0) continue;

      ctx.targetIdx = i;
      for (let rIdx = 0; rIdx !== destroys.length; rIdx++) {
        const rule = destroys[rIdx];
        const trigger = evalBytecode(rule.conditionBytecode, ctx);
        energyCost += BigInt(rule.opsCount + 1);

        if (trigger > 0n) {
          markDead(i, entities[i].id);
          break;
        }
      }
    }

    // 5a. Deterministic Reverse Swap & Pop for dead entities: O(deadCount * totalSlots)
    const slotCount = this.currSlots.length;
    if (deadIndices.length > 0) {
      deadIndices.sort((a, b) => b - a);
      for (let d = 0; d !== deadIndices.length; d++) {
        const deadIdx = deadIndices[d];
        const lastIdx = entities.length - 1;
        if (deadIdx !== lastIdx) {
          entities[deadIdx] = entities[lastIdx];
          for (let s = 0; s < slotCount; s++) {
            this.currSlots[s][deadIdx] = this.currSlots[s][lastIdx];
          }
        }
        entities.pop();
      }
    }

    // 5b. Append newly spawned entities into pre-allocated pool
    if (pendingSpawns.length > 0) {
      const nextCount = entities.length + pendingSpawns.length;
      this.ensureCapacity(nextCount);

      for (let sIdx = 0; sIdx !== pendingSpawns.length; sIdx++) {
        const spawn = pendingSpawns[sIdx];
        const newIdx = entities.length;
        this.spawnCounter++;
        const spawnedId = spawn.template.id + '_' + this.spawnCounter;

        entities.push({ id: spawnedId, spec: spawn.template });

        // Zero-fill all slots for newIdx first, then write initial values
        for (let s = 0; s < slotCount; s++) {
          this.currSlots[s][newIdx] = 0n;
        }
        for (const [slot, val] of spawn.initialSlots) {
          this.currSlots[slot][newIdx] = val;
        }

        this.events.push({
          type: 'spawned',
          tick: this.tick,
          parentId: spawn.parentId,
          spawnedId,
          templateId: spawn.template.id,
        });
      }
    }

    return energyCost;
  }

  public projectRenderPoints(): RenderPoint[] {
    const entities = this.entities;
    const n = entities.length;
    const points: RenderPoint[] = new Array<RenderPoint>(n);
    const ctx = this.sharedCtx;
    ctx.currSlots = this.currSlots;
    ctx.nextSlots = this.nextSlots;
    ctx.sourceIdx = -1;

    for (let i = 0; i !== n; i++) {
      const entity = entities[i];
      ctx.targetIdx = i;

      const x = evalBytecode(entity.spec.posBytecode.x, ctx);
      const y = evalBytecode(entity.spec.posBytecode.y, ctx);
      const z = evalBytecode(entity.spec.posBytecode.z, ctx);
      const lenses = entity.spec.lenses;
      let lens = lenses[0];
      for (let l = 0; l < lenses.length; l++) {
        if (lenses[l].name === this.activeLensName) {
          lens = lenses[l];
          break;
        }
      }
      const r = clampColorByte(evalBytecode(lens.r, ctx));
      const g = clampColorByte(evalBytecode(lens.g, ctx));
      const b = clampColorByte(evalBytecode(lens.b, ctx));
      points[i] = { id: entity.id, templateId: entity.spec.templateId, x, y, z, r, g, b };
    }
    return points;
  }

  public getTelemetry(): VMTelemetry {
    return {
      tick: this.tick,
      tickEnergy: this.lastTickEnergy,
      totalEnergy: this.totalEnergy,
      artifactCount: this.entities.length,
      entityCount: this.entities.length,
      slotBuffers: this.currSlots,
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