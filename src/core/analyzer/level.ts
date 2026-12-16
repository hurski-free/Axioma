/**
 * Declarative level specification and victory condition contracts.
 */

import type { ArtifactSpec, Dimension, ProfileId } from '../types';

export interface TargetZone {
  id: string;
  x: bigint;
  y: bigint;
  z: bigint;
  radiusSq: bigint;
}

export type VictoryCondition =
  | {
      type: 'zones_hold';
      targetArtifactIds: string[]; // empty array means any active artifacts
      minRequiredCount: number;    // n artifacts inside m zones
      zones: TargetZone[];
      holdTicks: number;           // consecutive ticks required
    }
  | {
      type: 'proximity';
      artifactA: string;
      artifactB: string;
      maxDistanceSq: bigint;
    }
  | {
      type: 'param_threshold';
      artifactId: string;
      paramName: string;
      minValue: bigint;
    };

export interface LevelSpec {
  id: string;
  title: string;
  dimension: Dimension;
  profile: ProfileId;
  allowCutoff: boolean;
  maxTicks: number;
  initialZoom?: bigint;
  lockedArtifacts: ArtifactSpec[]; // pre-existing entities that user cannot edit/delete
  conditions: VictoryCondition[];
}
