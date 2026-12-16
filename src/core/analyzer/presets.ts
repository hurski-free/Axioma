/**
 * Built-in interactive guide levels with formula hints and Architect sandbox presets.
 */

import type { ArtifactSpec, BlockBlueprint, MacroDef } from '../types';
import type { LevelSpec } from './level';

export interface GuidePreset {
  level: LevelSpec;
  description: string;
  hints: Array<string>;
  macros: Array<MacroDef>;
  blueprints: Array<BlockBlueprint>;
  artifacts: Array<ArtifactSpec>;
}

export const GUIDE_LEVELS: Array<GuidePreset> = [
  {
    level: {
      id: 'guide_01_discrete_motion',
      title: 'Guide 01: Discrete Motion & Top-Down Order',
      dimension: '1D',
      profile: 'Axioma_16_32',
      allowCutoff: false,
      maxTicks: 600,
      lockedArtifacts: [],
      conditions: [
        {
          type: 'zones_hold',
          targetArtifactIds: ['Particle'],
          minRequiredCount: 1,
          zones: [{ id: 'target_well', x: 0n, y: 0n, z: 0n, radiusSq: 1600n }], // |x| <= 40
          holdTicks: 100,
        },
      ],
    },
    description:
      'There is no "dt" variable here—only discrete ticks (S_t -> S_{t+1}). Bring Particle into the blue zone (|x| <= 40) and hold it there for 100 ticks.',
    hints: [
      'Top-down priority: parameters computed higher in the list already hold S_{t+1} values for lower parameters.',
      'Damping trick: try "vx - (vx / 8)" in vx so velocity decays smoothly without overshooting.',
      'Restoring force: subtract a fraction of position from velocity, e.g. "vx - (x / 16) - (vx / 8)".',
    ],
    macros: [],
    blueprints: [],
    artifacts: [
      {
        id: 'Particle',
        items: [
          { kind: 'param', name: 'vx', initial: 14, formula: 'vx' },
          { kind: 'param', name: 'x', initial: -160, formula: 'x + vx' },
        ],
        fields: [],
        positionBindings: { x: 'x' },
        lenses: [
          { name: 'Default', r: '56', g: '189', b: '248' },
          { name: 'VelocityLens', r: 'vx * 12 + 128', g: '180', b: '255 - vx * 12' },
        ],
      },
    ],
  },
  {
    level: {
      id: 'guide_02_invisible_fields',
      title: 'Guide 02: Invisible Matter & Scientific Lenses',
      dimension: '2D',
      profile: 'Axioma_32_64',
      allowCutoff: false,
      maxTicks: 1500,
      lockedArtifacts: [],
      conditions: [
        {
          type: 'zones_hold',
          targetArtifactIds: ['Probe'],
          minRequiredCount: 1,
          zones: [{ id: 'capture_zone', x: 0n, y: 0n, z: 0n, radiusSq: 22500n }], // r = 150
          holdTicks: 180,
        },
      ],
    },
    description:
      'DarkAttractor is invisible in Default optics (R=0, G=0, B=0) yet exerts field inflow on Motion.ax and Motion.ay. Switch to "MatterLens" in the top HUD to reveal it and stabilize Probe in orbit.',
    hints: [
      'Observation is free: switching Scientific Lenses during a run reveals hidden parameters at zero energy cost.',
      'Sub-pixel precision: if integer division truncates small forces to 0, scale coordinates up (e.g. x = -120000) and divide by 1000 in Render Position Bindings.',
      'Blocks have no ports: fields target "Motion.ax" and "Motion.ay" directly by namespace.',
    ],
    macros: [
      {
        name: 'distSq2D',
        args: ['x1', 'y1', 'x2', 'y2'],
        expr: '(x1 - x2) * (x1 - x2) + (y1 - y2) * (y1 - y2)',
      },
    ],
    blueprints: [
      {
        id: 'bp_inertia_2d',
        name: 'Inertia2D',
        params: [
          { name: 'ax', initial: 0, formula: '0' },
          { name: 'ay', initial: 0, formula: '0' },
          { name: 'vx', initial: 0, formula: 'vx + ax' },
          { name: 'vy', initial: 0, formula: 'vy + ay' },
        ],
      },
    ],
    artifacts: [
      {
        id: 'DarkAttractor',
        items: [
          { kind: 'param', name: 'x', initial: 0, formula: 'x' },
          { kind: 'param', name: 'y', initial: 0, formula: 'y' },
          { kind: 'param', name: 'mass', initial: 2400, formula: 'mass' },
        ],
        fields: [
          {
            name: 'PullX',
            targetParam: 'Motion.ax',
            formula:
              '(self.mass * (self.x - target.x)) / (distSq2D(self.x, self.y, target.x, target.y) + 400)',
          },
          {
            name: 'PullY',
            targetParam: 'Motion.ay',
            formula:
              '(self.mass * (self.y - target.y)) / (distSq2D(self.x, self.y, target.x, target.y) + 400)',
          },
        ],
        positionBindings: { x: 'x', y: 'y' },
        lenses: [
          { name: 'Default', r: '0', g: '0', b: '0' },
          { name: 'MatterLens', r: 'mass / 10', g: '60', b: '240' },
        ],
      },
      {
        id: 'Probe',
        items: [
          {
            kind: 'block',
            instanceName: 'Motion',
            blueprintId: 'bp_inertia_2d',
            initialOverrides: { vy: 6 },
          },
          { kind: 'param', name: 'x', initial: -120, formula: 'x + Motion.vx' },
          { kind: 'param', name: 'y', initial: 0, formula: 'y + Motion.vy' },
        ],
        fields: [],
        positionBindings: { x: 'x', y: 'y' },
        lenses: [
          { name: 'Default', r: '250', g: '204', b: '21' },
          { name: 'MatterLens', r: 'Motion.vx * 16 + 128', g: 'Motion.vy * 16 + 128', b: '255' },
        ],
      },
    ],
  },
  {
    level: {
      id: 'guide_03_quantum_lifecycle',
      title: 'Guide 03: Phase Counters & Particle Reactions',
      dimension: '2D',
      profile: 'Axioma_32_64',
      allowCutoff: false,
      maxTicks: 1000,
      lockedArtifacts: [],
      conditions: [
        {
          type: 'param_threshold',
          artifactId: 'Collector',
          paramName: 'charge',
          minValue: 60n,
        },
      ],
    },
    description:
      'Emitter uses a deterministic integer phase counter to spawn Quantum particles. Collector absorbs any particle possessing "quantumEnergy" upon overlap until charge reaches 60.',
    hints: [
      'Deterministic clock: "fire = timer / 20" evaluates to 1 every 20 ticks, and "timer - fire * 20" resets the counter without branches.',
      'Fundamental filtering: Absorb rules check "Target requires" parameter names—entities without those parameters pass through transparently.',
      'Cross-section tuning: increase overlap radius in Collector (e.g. "225 - distSq") so fast quanta do not tunnel past.',
    ],
    macros: [
      {
        name: 'distSq2D',
        args: ['x1', 'y1', 'x2', 'y2'],
        expr: '(x1 - x2) * (x1 - x2) + (y1 - y2) * (y1 - y2)',
      },
    ],
    blueprints: [],
    artifacts: [
      {
        id: 'Quantum',
        muted: true,
        items: [
          { kind: 'param', name: 'quantumEnergy', initial: 15, formula: 'quantumEnergy' },
          { kind: 'param', name: 'vx', initial: 7, formula: 'vx' },
          { kind: 'param', name: 'x', initial: 0, formula: 'x + vx' },
          { kind: 'param', name: 'y', initial: 0, formula: 'y' },
          { kind: 'param', name: 'age', initial: 0, formula: 'age + 1' },
        ],
        fields: [],
        positionBindings: { x: 'x', y: 'y' },
        lenses: [{ name: 'Default', r: '56', g: '189', b: '248' }],
        lifecycle: {
          spawns: [],
          absorbs: [],
          destroys: [{ id: 'decay', conditionExpr: 'age - 80' }],
        },
      },
      {
        id: 'Emitter',
        items: [
          { kind: 'param', name: 'x', initial: -140, formula: 'x' },
          { kind: 'param', name: 'y', initial: 0, formula: 'y' },
          {
            kind: 'param',
            name: 'timer',
            initial: 0,
            formula: '(timer + 1) - ((timer + 1) / 20) * 20',
          },
          { kind: 'param', name: 'fire', initial: 0, formula: 'timer / 19' },
        ],
        fields: [],
        positionBindings: { x: 'x', y: 'y' },
        lenses: [{ name: 'Default', r: '250', g: '204', b: '21' }],
        lifecycle: {
          spawns: [
            {
              id: 'emit_quantum',
              conditionExpr: 'fire',
              payloads: [
                {
                  templateArtifactId: 'Quantum',
                  initBindings: { x: 'self.x', y: 'self.y' },
                },
              ],
            },
          ],
          absorbs: [],
          destroys: [],
        },
      },
      {
        id: 'Collector',
        items: [
          { kind: 'param', name: 'x', initial: 140, formula: 'x' },
          { kind: 'param', name: 'y', initial: 0, formula: 'y' },
          { kind: 'param', name: 'charge', initial: 0, formula: 'charge' },
        ],
        fields: [],
        positionBindings: { x: 'x', y: 'y' },
        lenses: [
          { name: 'Default', r: '52', g: '211', b: '153' },
          { name: 'ChargeSpectrum', r: 'charge * 4', g: '255 - charge * 3', b: '140' },
        ],
        lifecycle: {
          spawns: [],
          absorbs: [
            {
              id: 'capture',
              requiredTargetParams: ['quantumEnergy'],
              conditionExpr: '144 - distSq2D(self.x, self.y, target.x, target.y)',
              destroySelf: false,
              absorberEffects: {
                charge: 'self.charge + target.quantumEnergy',
              },
            },
          ],
          destroys: [],
        },
      },
    ],
  },
];

export function createArchitectSpec(): LevelSpec {
  return {
    id: 'architect_sandbox',
    title: 'Architect Sandbox',
    dimension: '2D',
    profile: 'Axioma_32_64',
    allowCutoff: true,
    maxTicks: 999999999,
    lockedArtifacts: [],
    conditions: [],
  };
}
