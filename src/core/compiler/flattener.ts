/**
 * Flattens an artifact's ordered items (parameters and block instances)
 * into a single top-down evaluation sequence.
 */

import type { ArtifactSpec, BlockBlueprint } from '../types';

export interface FlatParam {
  fullName: string;
  initial: bigint;
  expr: string;
}

export function flattenArtifactParams(
  spec: ArtifactSpec,
  blueprints: Map<string, BlockBlueprint>
): FlatParam[] {
  const flat: FlatParam[] = [];

  for (const item of spec.items) {
    if (item.muted) continue;

    if (item.kind === 'param') {
      flat.push({
        fullName: item.name,
        initial: BigInt(item.initial),
        expr: item.formula,
      });
      continue;
    }

    const bp = blueprints.get(item.blueprintId);
    if (!bp) {
      throw new Error(`Block blueprint "${item.blueprintId}" not found`);
    }

    for (const param of bp.params) {
      if (param.muted) continue;

      let resolvedExpr = param.formula;

      // Namespace internal block parameters as InstanceName.paramName
      for (const localParam of bp.params) {
        const localRegex = new RegExp(`\\b${escapeRegExp(localParam.name)}\\b`, 'g');
        resolvedExpr = resolvedExpr.replace(
          localRegex,
          `${item.instanceName}.${localParam.name}`
        );
      }

      const overrideVal = item.initialOverrides?.[param.name];
      const effectiveInitial =
        overrideVal !== undefined && String(overrideVal).trim() !== ''
          ? overrideVal
          : param.initial;

      flat.push({
        fullName: `${item.instanceName}.${param.name}`,
        initial: BigInt(effectiveInitial),
        expr: resolvedExpr,
      });
    }
  }

  return flat;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
