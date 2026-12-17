/**
 * Persistent user library for reusable Artifact templates and Block blueprints
 * with self-contained JSON import/export support.
 */

import { ref, watch } from 'vue';
import type { ArtifactSpec, BlockBlueprint, Dimension, MacroDef, ProfileId } from '../core/types';

export interface SceneBundle {
  version: 1;
  kind: 'scene_bundle';
  meta: {
    title: string;
    dimension: Dimension;
    profile: ProfileId;
    allowCutoff: boolean;
  };
  lenses: string[];
  macros: MacroDef[];
  blueprints: BlockBlueprint[];
  artifacts: ArtifactSpec[];
}

export interface LibraryBundle {
  version: 1;
  artifacts: Array<ArtifactSpec>;
  blueprints: Array<BlockBlueprint>;
  macros?: Array<MacroDef>;
}

export interface ArtifactBundle {
  version: 1;
  kind: 'artifact_bundle';
  artifact: ArtifactSpec;
  blueprints: Array<BlockBlueprint>;
  macros: Array<MacroDef>;
}

const STORAGE_KEY = 'axioma_user_library_v1';

export function useLibrary() {
  const savedArtifacts = ref<Array<ArtifactSpec>>([]);
  const savedBlueprints = ref<Array<BlockBlueprint>>([]);
  const savedMacros = ref<Array<MacroDef>>([]);

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LibraryBundle>;
      if (Array.isArray(parsed.artifacts)) savedArtifacts.value = parsed.artifacts;
      if (Array.isArray(parsed.blueprints)) savedBlueprints.value = parsed.blueprints;
      if (Array.isArray(parsed.macros)) savedMacros.value = parsed.macros;
    }
  } catch {
    // Ignore corrupted storage
  }

  watch(
    [savedArtifacts, savedBlueprints, savedMacros],
    () => {
      const bundle: LibraryBundle = {
        version: 1,
        artifacts: savedArtifacts.value,
        blueprints: savedBlueprints.value,
        macros: savedMacros.value,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(bundle));
    },
    { deep: true }
  );

  function saveArtifactTemplate(art: ArtifactSpec): void {
    const clone: ArtifactSpec = JSON.parse(JSON.stringify(art));
    const existingIdx = savedArtifacts.value.findIndex((a) => a.id === clone.id);
    if (existingIdx !== -1) {
      savedArtifacts.value[existingIdx] = clone;
    } else {
      savedArtifacts.value.push(clone);
    }
  }

  function removeArtifactTemplate(idx: number): void {
    savedArtifacts.value.splice(idx, 1);
  }

  function saveBlueprintTemplate(bp: BlockBlueprint): void {
    const clone: BlockBlueprint = JSON.parse(JSON.stringify(bp));
    const existingIdx = savedBlueprints.value.findIndex((b) => b.id === clone.id);
    if (existingIdx !== -1) {
      savedBlueprints.value[existingIdx] = clone;
    } else {
      savedBlueprints.value.push(clone);
    }
  }

  function removeBlueprintTemplate(idx: number): void {
    savedBlueprints.value.splice(idx, 1);
  }

  function saveMacroTemplate(macro: MacroDef): void {
    const clone: MacroDef = JSON.parse(JSON.stringify(macro));
    const existingIdx = savedMacros.value.findIndex((m) => m.name === clone.name);
    if (existingIdx !== -1) {
      savedMacros.value[existingIdx] = clone;
    } else {
      savedMacros.value.push(clone);
    }
  }

  function buildSceneBundle(payload: {
    title: string;
    dimension: Dimension;
    profile: ProfileId;
    allowCutoff: boolean;
    lenses: string[];
    macros: MacroDef[];
    blueprints: BlockBlueprint[];
    artifacts: ArtifactSpec[];
  }): SceneBundle {
    return {
      version: 1,
      kind: 'scene_bundle',
      meta: {
        title: payload.title,
        dimension: payload.dimension,
        profile: payload.profile,
        allowCutoff: payload.allowCutoff,
      },
      lenses: JSON.parse(JSON.stringify(payload.lenses)),
      macros: JSON.parse(JSON.stringify(payload.macros)),
      blueprints: JSON.parse(JSON.stringify(payload.blueprints)),
      artifacts: JSON.parse(JSON.stringify(payload.artifacts)),
    };
  }

  function parseSceneBundle(rawText: string): SceneBundle {
    const data = JSON.parse(rawText) as Partial<SceneBundle>;
    if (data.version !== 1 || data.kind !== 'scene_bundle') {
      throw new Error('Invalid file format: expected Axioma SceneBundle (v1)');
    }
    if (!data.meta || !Array.isArray(data.artifacts)) {
      throw new Error('Corrupted SceneBundle: missing meta or artifacts list');
    }

    const validDims: Dimension[] = ['1D', '2D', '3D'];
    const validProfiles: ProfileId[] = [
      'Axioma_16_32',
      'Axioma_32_64',
      'Axioma_64_128',
      'Axioma_128_256',
    ];

    const dimension: Dimension = validDims.includes(data.meta.dimension)
      ? data.meta.dimension
      : '2D';
    const profile: ProfileId = validProfiles.includes(data.meta.profile)
      ? data.meta.profile
      : 'Axioma_32_64';

    const lenses =
      Array.isArray(data.lenses) && data.lenses.length > 0 ? data.lenses : ['Default'];
    if (!lenses.includes('Default')) {
      lenses.unshift('Default');
    }

    return {
      version: 1,
      kind: 'scene_bundle',
      meta: {
        title: String(data.meta.title || 'Imported Universe'),
        dimension,
        profile,
        allowCutoff: Boolean(data.meta.allowCutoff),
      },
      lenses,
      macros: Array.isArray(data.macros) ? data.macros : [],
      blueprints: Array.isArray(data.blueprints) ? data.blueprints : [],
      artifacts: data.artifacts,
    };
  }

  function buildSelfContainedArtifactBundle(
    art: ArtifactSpec,
    sceneBlueprints: Array<BlockBlueprint>,
    sceneMacros: Array<MacroDef>
  ): ArtifactBundle {
    const artClone: ArtifactSpec = JSON.parse(JSON.stringify(art));

    // 1. Collect all referenced block blueprints
    const usedBpIds = new Set(
      artClone.items.filter((i) => i.kind === 'block').map((i) => i.blueprintId)
    );
    const depsBlueprints: Array<BlockBlueprint> = JSON.parse(
      JSON.stringify(sceneBlueprints.filter((b) => usedBpIds.has(b.id)))
    );

    // 2. Collect all macros transitively referenced across artifact and block formulas
    const allFormulaText = JSON.stringify({ artClone, depsBlueprints });
    const depsMacros: Array<MacroDef> = [];
    const addedMacroNames = new Set<string>();

    let addedNew = true;
    while (addedNew) {
      addedNew = false;
      const searchScope = allFormulaText + JSON.stringify(depsMacros);
      for (const m of sceneMacros) {
        if (addedMacroNames.has(m.name)) continue;
        const callRegex = new RegExp(`\\b${m.name}\\s*\\(`);
        if (callRegex.test(searchScope)) {
          depsMacros.push(JSON.parse(JSON.stringify(m)));
          addedMacroNames.add(m.name);
          addedNew = true;
        }
      }
    }

    return {
      version: 1,
      kind: 'artifact_bundle',
      artifact: artClone,
      blueprints: depsBlueprints,
      macros: depsMacros,
    };
  }

  function exportToJson(payload: unknown): string {
    return JSON.stringify(payload, null, 2);
  }

  function importFromJson(rawJson: string): {
    artifact?: ArtifactSpec;
    blueprints?: Array<BlockBlueprint>;
    macros?: Array<MacroDef>;
  } {
    const data = JSON.parse(rawJson);
    if (!data || typeof data !== 'object') {
      throw new Error('Invalid JSON structure');
    }

    // 1. Self-contained ArtifactBundle
    if (data.kind === 'artifact_bundle' && data.artifact) {
      const bundle = data as ArtifactBundle;
      saveArtifactTemplate(bundle.artifact);
      bundle.blueprints?.forEach((b) => saveBlueprintTemplate(b));
      bundle.macros?.forEach((m) => saveMacroTemplate(m));
      return {
        artifact: bundle.artifact,
        blueprints: bundle.blueprints ?? [],
        macros: bundle.macros ?? [],
      };
    }

    // 2. Full LibraryBundle
    if (data.version === 1 && (Array.isArray(data.artifacts) || Array.isArray(data.blueprints))) {
      const bundle = data as LibraryBundle;
      bundle.artifacts?.forEach((a) => saveArtifactTemplate(a));
      bundle.blueprints?.forEach((b) => saveBlueprintTemplate(b));
      bundle.macros?.forEach((m) => saveMacroTemplate(m));
      return {
        blueprints: bundle.blueprints ?? [],
        macros: bundle.macros ?? [],
      };
    }

    // 3. Raw single ArtifactSpec
    if (typeof data.id === 'string' && Array.isArray(data.items) && data.positionBindings) {
      const artifact = data as ArtifactSpec;
      saveArtifactTemplate(artifact);
      return { artifact };
    }

    // 4. Raw single BlockBlueprint
    if (typeof data.id === 'string' && typeof data.name === 'string' && Array.isArray(data.params)) {
      const blueprint = data as BlockBlueprint;
      saveBlueprintTemplate(blueprint);
      return { blueprints: [blueprint] };
    }

    throw new Error('JSON format not recognized');
  }

  return {
    savedArtifacts,
    savedBlueprints,
    savedMacros,
    saveArtifactTemplate,
    removeArtifactTemplate,
    saveBlueprintTemplate,
    removeBlueprintTemplate,
    saveMacroTemplate,
    buildSceneBundle,
    parseSceneBundle,
    buildSelfContainedArtifactBundle,
    exportToJson,
    importFromJson,
  };
}
