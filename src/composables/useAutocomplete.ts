/**
 * Builds context-aware autocomplete suggestions for artifact parameters,
 * block outputs, macros, and field interaction formulas.
 */

import type { CompletionItem } from '../components/FormulaInput.vue';
import type { ArtifactSpec, BlockBlueprint, MacroDef } from '../core/types/index.ts';

export function buildSelfSuggestions(
  artifact: ArtifactSpec,
  blueprints: BlockBlueprint[],
  macros: MacroDef[]
): CompletionItem[] {
  const items: CompletionItem[] = [];

  for (const item of artifact.items) {
    if (item.kind === 'param') {
      items.push({
        label: item.name,
        insertText: item.name,
        kind: 'param',
        detail: `init: ${item.initial}`,
      });
    } else {
      const bp = blueprints.find((b) => b.id === item.blueprintId);
      if (!bp) continue;
      for (const p of bp.params) {
        const full = `${item.instanceName}.${p.name}`;
        items.push({
          label: full,
          insertText: full,
          kind: 'block',
          detail: bp.name,
        });
      }
    }
  }

  for (const m of macros) {
    items.push({
      label: `${m.name}(${m.args.join(', ')})`,
      insertText: `${m.name}()`,
      kind: 'macro',
      detail: 'macro',
    });
  }

  return items;
}

export function buildFieldSuggestions(
  artifact: ArtifactSpec,
  blueprints: BlockBlueprint[],
  macros: MacroDef[]
): CompletionItem[] {
  const items: CompletionItem[] = [];
  const base = buildSelfSuggestions(artifact, blueprints, []);

  for (const s of base) {
    items.push({
      label: `self.${s.label}`,
      insertText: `self.${s.insertText}`,
      kind: 'field',
      detail: 'owner',
    });
    items.push({
      label: `target.${s.label}`,
      insertText: `target.${s.insertText}`,
      kind: 'field',
      detail: 'receiver',
    });
  }

  for (const m of macros) {
    items.push({
      label: `${m.name}(${m.args.join(', ')})`,
      insertText: `${m.name}()`,
      kind: 'macro',
      detail: 'macro',
    });
  }

  return items;
}
