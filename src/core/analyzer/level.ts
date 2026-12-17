/**
 * Declarative level specification, parameter/artifact locks, and victory condition contracts.
 */

import type { ArtifactSpec, Dimension, ProfileId } from '../types';
import type { TickEvent } from '../vm';

export type ConditionVisual =
  | { shape: 'line_x'; value: bigint }
  | { shape: 'line_y'; value: bigint }
  | { shape: 'band_x'; min: bigint; max: bigint }
  | { shape: 'band_y'; min: bigint; max: bigint }
  | { shape: 'circle'; cx: bigint; cy: bigint; radius: bigint }
  | { shape: 'ring'; cx: bigint; cy: bigint; minRadius: bigint; maxRadius: bigint }
  | {
    shape: 'ellipse_ring';
    cx: bigint;
    cy: bigint;
    minRx: bigint;
    minRy: bigint;
    maxRx: bigint;
    maxRy: bigint;
  };

export interface VisualGuideItem {
  visual: ConditionVisual;
  met: boolean;
}

export type ArtifactLockMode = 'editable' | 'readonly' | 'sealed' | 'partial';

export interface ArtifactLockRule {
  artifactId: string;
  mode: ArtifactLockMode;
  canRemove?: boolean;
  hideInitials?: boolean;          // for 'sealed': mask initial values as ???
  hideFormulas?: boolean;          // for 'sealed': mask formulas as [SEALED AXIOM]
  editableInitials?: string[];     // for 'partial': list of param/block.param names allowed to edit initial
  editableFormulas?: string[];     // for 'partial': list of param/block.param names allowed to edit formula
  canAddItems?: boolean;           // for 'partial': allow adding new params/blocks to this artifact
  canEditFields?: boolean;         // for 'partial': allow editing fields
  canEditLifecycle?: boolean;      // for 'partial': allow editing spawns/absorbs/destroys
}

export interface LevelLocks {
  canAddArtifacts?: boolean;       // default true
  canRemoveArtifacts?: boolean;    // default true
  canAddMacros?: boolean;          // default true (allows player to create own macros)
  canAddBlueprints?: boolean;      // default true (allows player to create own blueprints)
  lockedMacroNames?: string[];     // specific preset macro names that cannot be edited/deleted
  lockedBlueprintIds?: string[];   // specific preset blueprint IDs that cannot be edited/deleted
  maxArtifacts?: number;
  artifacts?: ArtifactLockRule[];
}

export type VictoryCondition =
  | {
    type: 'param_threshold';
    label?: string;
    artifactId: string;
    paramName: string;
    minValue: bigint;
    visual?: ConditionVisual;
  }
  | {
    type: 'param_range_hold';
    label?: string;
    artifactId: string;
    paramName: string;
    minValue: bigint;
    maxValue: bigint;
    holdTicks: number;
    visual?: ConditionVisual;
  }
  | {
    type: 'oscillation';
    label?: string;
    artifactId: string;
    paramName: string;
    pivotValue: bigint;
    minCycles: number; // full crossings above and below pivotValue
    visual?: ConditionVisual;
  }
  | {
    type: 'param_delta';
    label?: string;
    artifactId: string;
    paramName: string;
    minAbsDelta: bigint; // |val(t) - val(0)| >= minAbsDelta (prevents static constants)
    visual?: ConditionVisual;
  }
  | {
    type: 'event_count';
    label?: string;
    eventType: TickEvent['type']; // 'spawned' | 'absorbed' | 'destroyed'
    templateId?: string;
    actorId?: string;
    minCount: number;
  }
  | {
    type: 'entity_count';
    label?: string;
    templateId?: string;
    minCount: number;
    maxCount?: number;
    holdTicks: number;
  }
  | {
    type: 'max_energy';
    label?: string;
    maxTotalEnergy: bigint;
  };

export interface LevelSpec {
  id: string;
  title: string;
  dimension: Dimension;
  profile: ProfileId;
  allowCutoff: boolean;
  maxTicks: number;
  initialZoom?: bigint;
  locks?: LevelLocks;
  conditions: VictoryCondition[];
}
