import type { StateBuffer } from './stack';

export type VMBackend = 'js' | 'wasm';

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

export interface VMTelemetry {
  tick: number;
  tickEnergy: bigint;
  totalEnergy: bigint;
  artifactCount: number;
  entityCount: number;
  slotBuffers: StateBuffer[];
  paramNameToSlot: Map<string, number>;
  events: TickEvent[];
}

export interface IAxiomaVM {
  readonly backend: VMBackend;
  reset(): void;
  setActiveLens(lensName: string): void;
  stepTick(): void;
  projectRenderPoints(): RenderPoint[];
  getTelemetry(): VMTelemetry;
}
