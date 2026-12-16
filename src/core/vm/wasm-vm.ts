/**
 * WebAssembly-accelerated VM backend implementing IAxiomaVM.
 * Serializes CompiledWorld into static C linear memory pools and reads
 * render/telemetry projections with zero JS heap allocations per tick.
 */

import {
  type CompiledArtifact,
  type CompiledWorld,
  PROFILES,
  type ProfileConfig,
  type ProfileId,
} from '../types';
import type { StateBuffer } from './stack';
import type { IAxiomaVM, RenderPoint, TickEvent, VMBackend, VMTelemetry } from './types';

interface WasmExports {
  memory: WebAssembly.Memory;
  configure_profile(storageBits: number, totalSlots: number, initialCount: number): void;
  reset_world(): void;
  step_tick(): void;
  project_render(activeLensIdx: number): void;
  ptr_constants(): number;
  ptr_bytecode(): number;
  ptr_int_pool(): number;
  ptr_bindings(): number;
  ptr_payloads(): number;
  ptr_steps(): number;
  ptr_fields(): number;
  ptr_spawns(): number;
  ptr_absorbs(): number;
  ptr_destroys(): number;
  ptr_lenses(): number;
  ptr_templates(): number;
  ptr_initial_ids(): number;
  ptr_curr_buf(): number;
  ptr_entities(): number;
  ptr_events(): number;
  ptr_render_out(): number;
  get_max_entities(): number;
  get_entity_count(): number;
  get_event_count(): number;
  get_tick(): number;
  get_last_tick_energy(): bigint;
  get_total_energy(): bigint;
}

let cachedExports: WasmExports | null = null;
let loadPromise: Promise<WasmExports | null> | null = null;

export async function preloadWasmCore(): Promise<boolean> {
  if (cachedExports) return true;
  if (!loadPromise) {
    loadPromise = (async () => {
      try {
        const resp = await fetch('/core.wasm');
        if (!resp.ok) return null;
        const bytes = await resp.arrayBuffer();
        const { instance } = await WebAssembly.instantiate(bytes, {
          env: {},
          wasi_snapshot_preview1: {
            proc_exit: () => {},
            fd_write: () => 0,
            fd_close: () => 0,
            fd_seek: () => 0,
          },
        });
        cachedExports = instance.exports as unknown as WasmExports;
        return cachedExports;
      } catch {
        return null;
      }
    })();
  }
  const res = await loadPromise;
  return res !== null;
}

export function isWasmReady(): boolean {
  return cachedExports !== null;
}

export class WasmAxiomaVM implements IAxiomaVM {
  public readonly backend: VMBackend = 'wasm';

  private readonly wasm: WasmExports;
  private readonly profile: ProfileConfig;
  private readonly world: CompiledWorld;

  private readonly templateList = new Array<CompiledArtifact>();
  private readonly templateIdToIdx = new Map<string, number>();
  private readonly lensNameToIdx = new Map<string, number>();
  private activeLensName = 'Default';

  constructor(world: CompiledWorld, profileId: ProfileId = 'Axioma_32_64') {
    if (!cachedExports) {
      throw new Error('WASM core is not loaded yet');
    }
    this.wasm = cachedExports;
    this.world = world;
    this.profile = PROFILES[profileId];

    if (this.world.totalSlots > 128) {
      throw new Error('WASM core supports up to 128 parameter slots');
    }

    this.uploadWorldToWasm();
  }

  private uploadWorldToWasm(): void {
    const w = this.wasm;
    const buf = w.memory.buffer;
    const i32 = new Int32Array(buf);
    const u32 = new Uint32Array(buf);
    const i64 = new BigInt64Array(buf);

    for (const [id, tpl] of this.world.templates) {
      this.templateIdToIdx.set(id, this.templateList.length);
      this.templateList.push(tpl);
    }
    for (const art of this.world.artifacts) {
      if (!this.templateIdToIdx.has(art.templateId)) {
        this.templateIdToIdx.set(art.templateId, this.templateList.length);
        this.templateList.push(art);
      }
    }

    if (this.templateList.length > 128) {
      throw new Error('WASM core supports up to 128 templates');
    }

    const firstTpl = this.templateList[0];
    if (firstTpl) {
      firstTpl.lenses.forEach((l, idx) => this.lensNameToIdx.set(l.name, idx));
    }

    const constList: Array<bigint> = [...this.world.constants];
    const addConst = (v: bigint): number => {
      const idx = constList.indexOf(v);
      if (idx !== -1) return idx;
      constList.push(v);
      return constList.length - 1;
    };

    const codeArr = new Array<number>();
    const intPool = new Array<number>();
    let bindCount = 0;
    let payloadCount = 0;
    let stepCount = 0;
    let fieldCount = 0;
    let spawnCount = 0;
    let absorbCount = 0;
    let destroyCount = 0;
    let lensCount = 0;

    const pushCode = (bc: Array<number>): [number, number] => {
      const off = codeArr.length;
      for (let i = 0; i !== bc.length; i++) codeArr.push(bc[i]);
      return [off, bc.length];
    };

    const pushInts = (nums: Array<number>): [number, number] => {
      const off = intPool.length;
      for (let i = 0; i !== nums.length; i++) intPool.push(nums[i]);
      return [off, nums.length];
    };

    const bindBase = w.ptr_bindings() >> 2;
    const payloadBase = w.ptr_payloads() >> 2;
    const stepBase = w.ptr_steps() >> 2;
    const fieldBase = w.ptr_fields() >> 3;
    const fieldBase32 = w.ptr_fields() >> 2;
    const spawnBase = w.ptr_spawns() >> 2;
    const absorbBase = w.ptr_absorbs() >> 2;
    const destroyBase = w.ptr_destroys() >> 2;
    const lensBase = w.ptr_lenses() >> 2;
    const tplBase = w.ptr_templates() >> 2;

    const writeBinding = (slot: number, codeOff: number, codeLen: number): void => {
      const o = bindBase + bindCount * 3;
      i32[o + 0] = slot;
      i32[o + 1] = codeOff;
      i32[o + 2] = codeLen;
      bindCount++;
    };

    const writePayload = (tplId: string, initMap: Map<number, Array<number>>): void => {
      const tplIdx = this.templateIdToIdx.get(tplId) ?? 0;
      const bOff = bindCount;
      for (const [slot, bc] of initMap) {
        const [cOff, cLen] = pushCode(bc);
        writeBinding(slot, cOff, cLen);
      }
      const o = payloadBase + payloadCount * 3;
      i32[o + 0] = tplIdx;
      i32[o + 1] = bOff;
      i32[o + 2] = bindCount - bOff;
      payloadCount++;
    };

    for (let tIdx = 0; tIdx !== this.templateList.length; tIdx++) {
      const tpl = this.templateList[tIdx];

      const mask = new Uint32Array(4);
      for (const slot of tpl.ownedSlots) {
        mask[slot >> 5] |= 1 << (slot & 31);
      }

      const initOff = bindCount;
      for (const [slot, val] of tpl.initialValues) {
        writeBinding(slot, addConst(val), 0);
      }
      const initCnt = bindCount - initOff;

      const stepsOff = stepCount;
      for (const st of tpl.steps) {
        const [cOff, cLen] = pushCode(st.bytecode);
        const o = stepBase + stepCount * 4;
        i32[o + 0] = st.slotIndex;
        i32[o + 1] = cOff;
        i32[o + 2] = cLen;
        i32[o + 3] = st.opsCount;
        stepCount++;
      }
      const stepsCnt = stepCount - stepsOff;

      const fieldsOff = fieldCount;
      for (const fld of tpl.fields) {
        const [cOff, cLen] = pushCode(fld.bytecode);
        const hasCut = fld.cutoffBytecode !== undefined && fld.cutoffThreshold !== undefined;
        let cutOff = 0;
        let cutLen = 0;
        if (hasCut) {
          const cutPair = pushCode(fld.cutoffBytecode!);
          cutOff = cutPair[0];
          cutLen = cutPair[1];
        }

        const o32 = fieldBase32 + fieldCount * 8;
        const o64 = fieldBase + fieldCount * 4;
        i32[o32 + 0] = fld.targetSlot;
        i32[o32 + 1] = cOff;
        i32[o32 + 2] = cLen;
        i32[o32 + 3] = fld.opsCount;
        i32[o32 + 4] = hasCut ? 1 : 0;
        i32[o32 + 5] = cutOff;
        i32[o32 + 6] = cutLen;
        i32[o32 + 7] = 0;
        i64[o64 + 3] = hasCut ? fld.cutoffThreshold! : 0n;
        fieldCount++;
      }
      const fieldsCnt = fieldCount - fieldsOff;

      const spawnsOff = spawnCount;
      for (const sp of tpl.lifecycle.spawns) {
        const [cOff, cLen] = pushCode(sp.conditionBytecode);
        const pOff = payloadCount;
        for (const pl of sp.payloads) {
          writePayload(pl.templateId, pl.initBytecode);
        }
        const o = spawnBase + spawnCount * 5;
        i32[o + 0] = cOff;
        i32[o + 1] = cLen;
        i32[o + 2] = sp.opsCount;
        i32[o + 3] = pOff;
        i32[o + 4] = payloadCount - pOff;
        spawnCount++;
      }
      const spawnsCnt = spawnCount - spawnsOff;

      const absorbsOff = absorbCount;
      for (const ab of tpl.lifecycle.absorbs) {
        const [reqOff, reqLen] = pushInts(ab.requiredTargetSlots);
        const [cOff, cLen] = pushCode(ab.conditionBytecode);
        const effOff = bindCount;
        for (const [slot, bc] of ab.absorberEffects) {
          const [ecOff, ecLen] = pushCode(bc);
          writeBinding(slot, ecOff, ecLen);
        }
        const effCnt = bindCount - effOff;

        const pOff = payloadCount;
        for (const pl of ab.spawns) {
          writePayload(pl.templateId, pl.initBytecode);
        }
        const pCnt = payloadCount - pOff;

        const o = absorbBase + absorbCount * 10;
        i32[o + 0] = reqOff;
        i32[o + 1] = reqLen;
        i32[o + 2] = cOff;
        i32[o + 3] = cLen;
        i32[o + 4] = ab.opsCount;
        i32[o + 5] = ab.destroySelf ? 1 : 0;
        i32[o + 6] = effOff;
        i32[o + 7] = effCnt;
        i32[o + 8] = pOff;
        i32[o + 9] = pCnt;
        absorbCount++;
      }
      const absorbsCnt = absorbCount - absorbsOff;

      const destroysOff = destroyCount;
      for (const ds of tpl.lifecycle.destroys) {
        const [cOff, cLen] = pushCode(ds.conditionBytecode);
        const o = destroyBase + destroyCount * 3;
        i32[o + 0] = cOff;
        i32[o + 1] = cLen;
        i32[o + 2] = ds.opsCount;
        destroyCount++;
      }
      const destroysCnt = destroyCount - destroysOff;

      const [pxOff, pxLen] = pushCode(tpl.posBytecode.x);
      const [pyOff, pyLen] = pushCode(tpl.posBytecode.y);
      const [pzOff, pzLen] = pushCode(tpl.posBytecode.z);

      const lensesOff = lensCount;
      for (const l of tpl.lenses) {
        const [rOff, rLen] = pushCode(l.r);
        const [gOff, gLen] = pushCode(l.g);
        const [bOff, bLen] = pushCode(l.b);
        const o = lensBase + lensCount * 6;
        i32[o + 0] = rOff;
        i32[o + 1] = rLen;
        i32[o + 2] = gOff;
        i32[o + 3] = gLen;
        i32[o + 4] = bOff;
        i32[o + 5] = bLen;
        lensCount++;
      }
      const lensesCnt = lensCount - lensesOff;

      const to = tplBase + tIdx * 24;
      u32[to + 0] = mask[0];
      u32[to + 1] = mask[1];
      u32[to + 2] = mask[2];
      u32[to + 3] = mask[3];
      i32[to + 4] = initOff;
      i32[to + 5] = initCnt;
      i32[to + 6] = stepsOff;
      i32[to + 7] = stepsCnt;
      i32[to + 8] = fieldsOff;
      i32[to + 9] = fieldsCnt;
      i32[to + 10] = spawnsOff;
      i32[to + 11] = spawnsCnt;
      i32[to + 12] = absorbsOff;
      i32[to + 13] = absorbsCnt;
      i32[to + 14] = destroysOff;
      i32[to + 15] = destroysCnt;
      i32[to + 16] = pxOff;
      i32[to + 17] = pxLen;
      i32[to + 18] = pyOff;
      i32[to + 19] = pyLen;
      i32[to + 20] = pzOff;
      i32[to + 21] = pzLen;
      i32[to + 22] = lensesOff;
      i32[to + 23] = lensesCnt;
    }

    const constBase = w.ptr_constants() >> 3;
    for (let i = 0; i !== constList.length; i++) {
      const val = constList[i];
      i64[constBase + i * 2] = BigInt.asIntN(64, val);
      i64[constBase + i * 2 + 1] = BigInt.asIntN(64, val >> 64n);
    }

    const bcBase = w.ptr_bytecode() >> 2;
    for (let i = 0; i !== codeArr.length; i++) {
      i32[bcBase + i] = codeArr[i];
    }

    const ipBase = w.ptr_int_pool() >> 2;
    for (let i = 0; i !== intPool.length; i++) {
      i32[ipBase + i] = intPool[i];
    }

    const initIdsBase = w.ptr_initial_ids() >> 2;
    const initArts = this.world.artifacts;
    for (let i = 0; i !== initArts.length; i++) {
      i32[initIdsBase + i] = this.templateIdToIdx.get(initArts[i].templateId) ?? 0;
    }

    w.configure_profile(this.profile.storageBits, this.world.totalSlots, initArts.length);
  }

  public reset(): void {
    this.wasm.reset_world();
  }

  public setActiveLens(lensName: string): void {
    this.activeLensName = lensName;
  }

  public stepTick(): void {
    this.wasm.step_tick();
  }

  public projectRenderPoints(): Array<RenderPoint> {
    const lensIdx = this.lensNameToIdx.get(this.activeLensName) ?? 0;
    this.wasm.project_render(lensIdx);

    const count = this.wasm.get_entity_count();
    const buf = this.wasm.memory.buffer;
    const i32 = new Int32Array(buf);
    const i64 = new BigInt64Array(buf);

    const entBase = this.wasm.ptr_entities() >> 2;
    const outBase = this.wasm.ptr_render_out() >> 3;
    const points = new Array<RenderPoint>(count);

    for (let i = 0; i !== count; i++) {
      const eo = entBase + i * 2;
      const uid = i32[eo + 0];
      const tplIdx = i32[eo + 1];
      const tplId = this.templateList[tplIdx]?.id ?? 'Artifact';
      const id =
        uid === i + 1 && this.world.artifacts[i] !== undefined
          ? this.world.artifacts[i].id
          : `${tplId}_${uid}`;

      const ro = outBase + i * 8;
      const x = (i64[ro + 1] << 64n) | BigInt.asUintN(64, i64[ro + 0]);
      const y = (i64[ro + 3] << 64n) | BigInt.asUintN(64, i64[ro + 2]);
      const z = (i64[ro + 5] << 64n) | BigInt.asUintN(64, i64[ro + 4]);
      const rgb = Number(i64[ro + 6]);

      points[i] = {
        id,
        templateId: tplId,
        x,
        y,
        z,
        r: (rgb >> 16) & 0xff,
        g: (rgb >> 8) & 0xff,
        b: rgb & 0xff,
      };
    }

    return points;
  }

  public getTelemetry(): VMTelemetry {
    const w = this.wasm;
    const tick = w.get_tick();
    const count = w.get_entity_count();
    const maxEnt = w.get_max_entities();
    const buf = w.memory.buffer;
    const i32 = new Int32Array(buf);

    const slotBuffers = new Array<StateBuffer>(this.world.totalSlots);
    const bits = this.profile.storageBits;
    const rawByteBase = w.ptr_curr_buf();

    for (let s = 0; s !== this.world.totalSlots; s++) {
      if (bits === 128) {
        const arr = new Array<bigint>(count);
        const src = new BigInt64Array(buf, rawByteBase + s * maxEnt * 16, count * 2);
        for (let i = 0; i !== count; i++) {
          const lo = BigInt.asUintN(64, src[i * 2]);
          const hi = src[i * 2 + 1];
          arr[i] = (hi << 64n) | lo;
        }
        slotBuffers[s] = arr;
      } else {
        const view = new BigInt64Array(count);
        if (bits === 16) {
          const src = new Int16Array(buf, rawByteBase + s * maxEnt * 2, count);
          for (let i = 0; i !== count; i++) view[i] = BigInt(src[i]);
        } else if (bits === 32) {
          const src = new Int32Array(buf, rawByteBase + s * maxEnt * 4, count);
          for (let i = 0; i !== count; i++) view[i] = BigInt(src[i]);
        } else {
          const src = new BigInt64Array(buf, rawByteBase + s * maxEnt * 8, count);
          view.set(src);
        }
        slotBuffers[s] = view;
      }
    }

    const evCount = w.get_event_count();
    const evBase = w.ptr_events() >> 2;
    const events = new Array<TickEvent>();

    for (let e = 0; e !== evCount; e++) {
      const o = evBase + e * 4;
      const type = i32[o + 0];
      const pUid = i32[o + 1];
      const sUid = i32[o + 2];
      const tplIdx = i32[o + 3];

      if (type === 1) {
        const tplId = this.templateList[tplIdx]?.id ?? 'Artifact';
        events.push({
          type: 'spawned',
          tick,
          parentId: `Entity_${pUid}`,
          spawnedId: `${tplId}_${sUid}`,
          templateId: tplId,
        });
      } else if (type === 2) {
        events.push({
          type: 'absorbed',
          tick,
          absorberId: `Entity_${pUid}`,
          absorbedId: `Entity_${sUid}`,
        });
      } else if (type === 3) {
        events.push({
          type: 'destroyed',
          tick,
          artifactId: `Entity_${pUid}`,
        });
      }
    }

    return {
      tick,
      tickEnergy: w.get_last_tick_energy(),
      totalEnergy: w.get_total_energy(),
      artifactCount: count,
      entityCount: count,
      slotBuffers,
      paramNameToSlot: this.world.paramNameToSlot,
      events,
    };
  }
}
