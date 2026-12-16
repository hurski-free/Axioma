/**
 * Compiles editor specifications (artifacts, macros, blocks, fields, lenses, lifecycle)
 * into a flat, deterministic bytecode representation ready for the VM.
 */

import { parseExpr, resolveAndOptimizeAST } from '../parser';
import {
  type ArtifactSpec,
  type BlockBlueprint,
  type CompiledAbsorbRule,
  type CompiledArtifact,
  type CompiledDestroyRule,
  type CompiledField,
  type CompiledLifecycle,
  type CompiledParamStep,
  type CompiledSpawnPayload,
  type CompiledSpawnRule,
  type CompiledWorld,
  type MacroDef,
  OpCode,
  type SpawnPayload,
} from '../types';
import { emitBytecode } from './emitter';
import { flattenArtifactParams } from './flattener';

export function compileWorld(
  specs: ArtifactSpec[],
  macrosList: MacroDef[],
  blueprintsList: BlockBlueprint[],
  allowCutoff: boolean,
): CompiledWorld {
  const macros = new Map(macrosList.map((m) => [m.name, m]));
  const blueprints = new Map(blueprintsList.map((b) => [b.id, b]));

  const paramNameToSlot = new Map<string, number>();
  let nextSlot = 0;

  const getOrCreateSlot = (name: string): number => {
    let slot = paramNameToSlot.get(name);
    if (slot === undefined) {
      slot = nextSlot++;
      paramNameToSlot.set(name, slot);
    }
    return slot;
  };

  const constants: bigint[] = [];
  const addConstant = (val: bigint): number => {
    const existingIdx = constants.indexOf(val);
    if (existingIdx !== -1) return existingIdx;
    constants.push(val);
    return constants.length - 1;
  };

  const compilePairExpr = (expr: string): { bytecode: number[]; opsCount: number } => {
    const ast = resolveAndOptimizeAST(parseExpr(expr), macros);
    return emitBytecode(ast, {
      getOrCreateSlot,
      addConstant,
      computedInCurrentTick: new Set(),
      isFieldContext: true,
    });
  };

  const compileSelfExpr = (
    expr: string,
    latestSlots: Set<number>
  ): { bytecode: number[]; opsCount: number } => {
    const normalized = expr.replace(/\bself\./g, '');
    const ast = resolveAndOptimizeAST(parseExpr(normalized), macros);
    return emitBytecode(ast, {
      getOrCreateSlot,
      addConstant,
      computedInCurrentTick: latestSlots,
      isFieldContext: false,
    });
  };

  const compilePayload = (payload: SpawnPayload, isPairContext: boolean): CompiledSpawnPayload => {
    const initBytecode = new Map<number, number[]>();
    let totalOps = 0;

    for (const [paramName, expr] of Object.entries(payload.initBindings)) {
      const slot = getOrCreateSlot(paramName);
      const res = isPairContext ? compilePairExpr(expr) : compileSelfExpr(expr, new Set());
      initBytecode.set(slot, res.bytecode);
      totalOps += res.opsCount;
    }

    return {
      templateId: payload.templateArtifactId,
      initBytecode,
      opsCount: totalOps,
    };
  };

  const compileSingleArtifact = (spec: ArtifactSpec): CompiledArtifact => {
    const flatParams = flattenArtifactParams(spec, blueprints);
    const ownedSlots = new Set<number>();
    const seenLocalNames = new Set<string>();

    for (const fp of flatParams) {
      if (seenLocalNames.has(fp.fullName)) {
        throw new Error(`Duplicate parameter "${fp.fullName}" in artifact "${spec.id}"`);
      }
      seenLocalNames.add(fp.fullName);
      ownedSlots.add(getOrCreateSlot(fp.fullName));
    }

    const initialValues = new Map<number, bigint>();
    const steps: CompiledParamStep[] = [];
    const computedInCurrentTick = new Set<number>();

    for (const fp of flatParams) {
      const slot = getOrCreateSlot(fp.fullName);
      initialValues.set(slot, fp.initial);

      const ast = resolveAndOptimizeAST(parseExpr(fp.expr), macros);
      const { bytecode, opsCount } = emitBytecode(ast, {
        getOrCreateSlot,
        addConstant,
        computedInCurrentTick,
        isFieldContext: false,
      });

      steps.push({
        slotIndex: slot,
        name: fp.fullName,
        bytecode,
        opsCount,
      });

      computedInCurrentTick.add(slot);
    }

    // Compile fields owned by this artifact (inherited by spawned clones as well)
    const fields: CompiledField[] = [];
    for (const field of spec.fields) {
      if (field.muted) continue;

      const ast = resolveAndOptimizeAST(parseExpr(field.formula), macros);
      const { bytecode, opsCount } = emitBytecode(ast, {
        getOrCreateSlot,
        addConstant,
        computedInCurrentTick: new Set(),
        isFieldContext: true,
      });

      let cutoffBytecode: number[] | undefined;
      let cutoffThreshold: bigint | undefined;

      if (allowCutoff && field.cutoffExpr && field.cutoffThreshold !== undefined) {
        const cutoffAst = resolveAndOptimizeAST(parseExpr(field.cutoffExpr), macros);
        cutoffBytecode = emitBytecode(cutoffAst, {
          getOrCreateSlot,
          addConstant,
          computedInCurrentTick: new Set(),
          isFieldContext: true,
        }).bytecode;
        cutoffThreshold = BigInt(field.cutoffThreshold);
      }

      fields.push({
        targetParamName: field.targetParam,
        targetSlot: getOrCreateSlot(field.targetParam),
        bytecode,
        opsCount,
        cutoffBytecode,
        cutoffThreshold,
      });
    }

    const compileProjection = (expr?: string): number[] => {
      if (!expr || expr.trim() === '') {
        return [OpCode.PUSH_CONST, addConstant(0n)];
      }
      const ast = resolveAndOptimizeAST(parseExpr(expr), macros);
      return emitBytecode(ast, {
        getOrCreateSlot,
        addConstant,
        computedInCurrentTick: new Set(),
        isFieldContext: false,
      }).bytecode;
    };

    const posBytecode = {
      x: compileProjection(spec.positionBindings.x),
      y: compileProjection(spec.positionBindings.y),
      z: compileProjection(spec.positionBindings.z),
    };

    const lensSpecs =
      spec.lenses.length > 0
        ? spec.lenses
        : [{ name: 'Default', r: '0', g: '0', b: '0' }];

    const lenses = lensSpecs.map((lens) => {
      if (lens.muted) {
        const zero = [OpCode.PUSH_CONST, addConstant(0n)];
        return { name: lens.name, r: zero, g: zero, b: zero };
      }
      return {
        name: lens.name,
        r: compileProjection(lens.r),
        g: compileProjection(lens.g),
        b: compileProjection(lens.b),
      };
    });


    // Compile lifecycle rules (spawns, absorbs, destroys)
    const lifecycle: CompiledLifecycle = { spawns: [], absorbs: [], destroys: [] };

    if (spec.lifecycle) {
      for (const sp of spec.lifecycle.spawns) {
        if (sp.muted) continue;
        const cond = compileSelfExpr(sp.conditionExpr, new Set());
        const payloads = sp.payloads.map((p) => compilePayload(p, false));
        const opsCount = cond.opsCount + payloads.reduce((acc, p) => acc + p.opsCount, 0);
        lifecycle.spawns.push({ conditionBytecode: cond.bytecode, payloads, opsCount });
      }

      for (const ab of spec.lifecycle.absorbs) {
        if (ab.muted) continue;
        const requiredTargetSlots = ab.requiredTargetParams.map((pName) => getOrCreateSlot(pName));
        const cond = compilePairExpr(ab.conditionExpr);
        const absorberEffects = new Map<number, number[]>();
        let opsCount = cond.opsCount;

        if (ab.absorberEffects) {
          for (const [pName, expr] of Object.entries(ab.absorberEffects)) {
            const slot = getOrCreateSlot(pName);
            const eff = compilePairExpr(expr);
            absorberEffects.set(slot, eff.bytecode);
            opsCount += eff.opsCount;
          }
        }

        const spawns = (ab.spawns ?? []).map((p) => compilePayload(p, true));
        opsCount += spawns.reduce((acc, p) => acc + p.opsCount, 0);

        lifecycle.absorbs.push({
          requiredTargetSlots,
          conditionBytecode: cond.bytecode,
          destroySelf: Boolean(ab.destroySelf),
          absorberEffects,
          spawns,
          opsCount,
        });
      }

      for (const ds of spec.lifecycle.destroys) {
        if (ds.muted) continue;
        const cond = compileSelfExpr(ds.conditionExpr, new Set());
        lifecycle.destroys.push({ conditionBytecode: cond.bytecode, opsCount: cond.opsCount });
      }
    }

    return {
      id: spec.id,
      templateId: spec.id,
      ownedSlots,
      initialValues,
      steps,
      fields,
      posBytecode,
      lenses,
      lifecycle,
    };
  };

  // Check duplicate artifact IDs on scene
  const seenArtifactIds = new Set<string>();
  for (const spec of specs) {
    if (seenArtifactIds.has(spec.id)) {
      throw new Error(`Duplicate artifact ID "${spec.id}" in simulation`);
    }
    seenArtifactIds.add(spec.id);
  }

  // Register all templates (including muted scene specs so they can act as spawn templates)
  const templates = new Map<string, CompiledArtifact>();

  for (const tplSpec of specs) {
    const compiled = compileSingleArtifact(tplSpec);
    templates.set(tplSpec.id, compiled);
  }

  const compiledArtifacts: CompiledArtifact[] = [];
  for (const spec of specs) {
    if (spec.muted) continue;
    compiledArtifacts.push(templates.get(spec.id)!);
  }

  return {
    totalSlots: nextSlot,
    paramNameToSlot,
    constants,
    artifacts: compiledArtifacts,
    templates,
  };
}
