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
            formula: '(timer + 1) - fire * 20',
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
  {
    level: {
      id: 'guide_04_cascade_stress',
      title: 'Guide 04: 30-Node Quantum Cascade (Stress Test)',
      dimension: '2D',
      profile: 'Axioma_128_256',
      allowCutoff: false,
      maxTicks: 300,
      initialZoom: 5n,
      lockedArtifacts: [],
      conditions: [
        {
          type: 'param_threshold',
          artifactId: 'FinalCollector_01',
          paramName: 'totalCharge',
          minValue: 20000n,
        },
      ],
    },
    description:
      'Benchmark cascade: 10 Primary Emitters fire QuantaA directly from their centers across 1,200 units into 10 Relay Transceivers (firing QuantaB upon 2x energy buildup) toward 10 Final Collectors.',
    hints: [
      'Camera scale is pre-configured (1px = 5) to fit the entire 2,400-unit cascade bridge.',
      'Switch to "EnergySpectrum" lens in the top HUD to inspect charge buildup in relays and collectors.',
      'Open "⏱ Perf" in the HUD to monitor entity count, per-tick Action Energy, and stepTick() latency.',
    ],
    macros: [
      {
        name: 'distSq2D',
        args: ['x1', 'y1', 'x2', 'y2'],
        expr: '(x1 - x2) * (x1 - x2) + (y1 - y2) * (y1 - y2)',
      },
      {
        name: 'waveHarmonic',
        args: ['p', 'f'],
        expr: '((p * f + 17) * (p - f) / 64) - ((p * p) / 128)',
      },
    ],
    blueprints: [],
    artifacts: [
      // Template 1: Primary Quantum (Stage 1 -> Stage 2, distance 1200, flight time ~80-100 ticks)
      {
        id: 'QuantaA',
        muted: true,
        items: [
          { kind: 'param', name: 'qEnergyA', initial: 10, formula: 'qEnergyA' },
          { kind: 'param', name: 'vx', initial: 12, formula: 'vx' },
          { kind: 'param', name: 'vy', initial: 0, formula: 'vy' },
          { kind: 'param', name: 'x', initial: 0, formula: 'x + vx' },
          { kind: 'param', name: 'y', initial: 0, formula: 'y + vy' },
          { kind: 'param', name: 'spin', initial: 7, formula: 'waveHarmonic(age, spin) + 13' },
          { kind: 'param', name: 'flux', initial: 3, formula: 'waveHarmonic(spin, qEnergyA) / 4' },
          { kind: 'param', name: 'age', initial: 0, formula: 'age + 1' },
        ],
        fields: [],
        positionBindings: { x: 'x', y: 'y' },
        lenses: [
          { name: 'Default', r: '56', g: '189', b: '248' },
          { name: 'EnergySpectrum', r: '80', g: '220', b: '255' },
        ],
        lifecycle: {
          spawns: [],
          absorbs: [],
          destroys: [{ id: 'decay_a', conditionExpr: 'age - 100' }],
        },
      },

      // Template 2: Secondary Quantum (Stage 2 -> Stage 3, distance 1200, flight time ~100-120 ticks)
      {
        id: 'QuantaB',
        muted: true,
        items: [
          { kind: 'param', name: 'qEnergyB', initial: 20, formula: 'qEnergyB' },
          { kind: 'param', name: 'vx', initial: 10, formula: 'vx' },
          { kind: 'param', name: 'vy', initial: 0, formula: 'vy' },
          { kind: 'param', name: 'x', initial: 0, formula: 'x + vx' },
          { kind: 'param', name: 'y', initial: 0, formula: 'y + vy' },
          { kind: 'param', name: 'spin', initial: 11, formula: 'waveHarmonic(age, spin) + 19' },
          { kind: 'param', name: 'flux', initial: 5, formula: 'waveHarmonic(spin, qEnergyB) / 4' },
          { kind: 'param', name: 'age', initial: 0, formula: 'age + 1' },
        ],
        fields: [],
        positionBindings: { x: 'x', y: 'y' },
        lenses: [
          { name: 'Default', r: '244', g: '114', b: '182' },
          { name: 'EnergySpectrum', r: '255', g: '140', b: '60' },
        ],
        lifecycle: {
          spawns: [],
          absorbs: [],
          destroys: [{ id: 'decay_b', conditionExpr: 'age - 400' }],
        },
      },

      // Stage 1: 10 Primary Emitters at x = -1200 (fire 2 quanta per tick straight from center)
      ...Array.from({ length: 10 }, (_, idx): ArtifactSpec => {
        const yPos = (idx - 4.5) * 220;
        const num = String(idx + 1).padStart(2, '0');
        return {
          id: `Emitter_${num}`,
          items: [
            { kind: 'param', name: 'x', initial: -1200, formula: 'x' },
            { kind: 'param', name: 'y', initial: yPos, formula: 'y' },
          ],
          fields: [],
          positionBindings: { x: 'x', y: 'y' },
          lenses: [
            { name: 'Default', r: '250', g: '204', b: '21' },
            { name: 'EnergySpectrum', r: '250', g: '204', b: '21' },
          ],
          lifecycle: {
            spawns: [
              {
                id: 'fire_burst_a',
                conditionExpr: '1',
                payloads: [
                  { templateArtifactId: 'QuantaA', initBindings: { x: 'self.x', y: 'self.y', vx: '12' } },
                  { templateArtifactId: 'QuantaA', initBindings: { x: 'self.x', y: 'self.y', vx: '15' } },
                ],
              },
            ],
            absorbs: [],
            destroys: [],
          },
        };
      }),

      // Stage 2: 10 Relay Transceivers at x = 0 (absorb QuantaA, fire 2x QuantaB at buffer >= 20)
      ...Array.from({ length: 10 }, (_, idx): ArtifactSpec => {
        const yPos = (idx - 4.5) * 220;
        const num = String(idx + 1).padStart(2, '0');
        return {
          id: `Relay_${num}`,
          items: [
            { kind: 'param', name: 'x', initial: 0, formula: 'x' },
            { kind: 'param', name: 'y', initial: yPos, formula: 'y' },
            { kind: 'param', name: 'discharge', initial: 0, formula: 'buffer / 20' },
            { kind: 'param', name: 'buffer', initial: 0, formula: 'buffer - discharge * 20' },
          ],
          fields: [],
          positionBindings: { x: 'x', y: 'y' },
          lenses: [
            { name: 'Default', r: '168', g: '85', b: '247' },
            { name: 'EnergySpectrum', r: 'buffer * 12', g: '100', b: '255' },
          ],
          lifecycle: {
            spawns: [
              {
                id: 'relay_fire_b',
                conditionExpr: 'discharge',
                payloads: [
                  { templateArtifactId: 'QuantaB', initBindings: { x: 'self.x', y: 'self.y', vx: '10' } },
                  { templateArtifactId: 'QuantaB', initBindings: { x: 'self.x', y: 'self.y', vx: '13' } },
                ],
              },
            ],
            absorbs: [
              {
                id: 'absorb_a',
                requiredTargetParams: ['qEnergyA'],
                conditionExpr: '2500 - distSq2D(self.x, self.y, target.x, target.y)',
                destroySelf: false,
                absorberEffects: {
                  buffer: 'self.buffer + target.qEnergyA',
                },
              },
            ],
            destroys: [],
          },
        };
      }),

      // Stage 3: 10 Final Collectors at x = 1200 (absorb QuantaB)
      ...Array.from({ length: 10 }, (_, idx): ArtifactSpec => {
        const yPos = (idx - 4.5) * 220;
        const num = String(idx + 1).padStart(2, '0');
        return {
          id: `FinalCollector_${num}`,
          items: [
            { kind: 'param', name: 'x', initial: 1200, formula: 'x' },
            { kind: 'param', name: 'y', initial: yPos, formula: 'y' },
            { kind: 'param', name: 'totalCharge', initial: 0, formula: 'totalCharge' },
          ],
          fields: [],
          positionBindings: { x: 'x', y: 'y' },
          lenses: [
            { name: 'Default', r: '52', g: '211', b: '153' },
            { name: 'EnergySpectrum', r: 'totalCharge / 20', g: '255', b: '120' },
          ],
          lifecycle: {
            spawns: [],
            absorbs: [
              {
                id: 'absorb_b',
                requiredTargetParams: ['qEnergyB'],
                conditionExpr: '2500 - distSq2D(self.x, self.y, target.x, target.y)',
                destroySelf: false,
                absorberEffects: {
                  totalCharge: 'self.totalCharge + target.qEnergyB',
                },
              },
            ],
            destroys: [],
          },
        };
      }),
    ],
  },
  {
    level: {
      id: 'guide_05_cosmological_128_256',
      title: 'Guide 05: Cosmological Cascade 10^30 (Axioma_128_256)',
      dimension: '2D',
      profile: 'Axioma_128_256',
      allowCutoff: false,
      maxTicks: 300,
      initialZoom: 5000000000000000000000000000n,
      lockedArtifacts: [],
      conditions: [
        {
          type: 'param_threshold',
          artifactId: 'FinalCollector_01',
          paramName: 'totalCharge',
          minValue: 500000n,
        },
      ],
    },
    description:
      'Cosmological 256-bit stress test: 10 Emitters fire high-velocity quanta across 10^30 Planck units. Pairwise distance checks compute squared intervals up to 10^60 (~200 bits) every tick to benchmark 256-bit arithmetic.',
    hints: [
      'Numbers beyond 2^53 must be written as exact integer literals in formulas or string initials.',
      'Intermediate squares (dx^2 + dy^2) reach ~10^60, requiring the 256-bit compute stack of Axioma_128_256.',
      'Compare "Core: JS (BigInt)" vs "Core: WASM (C)" in Statistics over 300 ticks.',
    ],
    macros: [
      {
        name: 'distSq2D',
        args: ['x1', 'y1', 'x2', 'y2'],
        expr: '(x1 - x2) * (x1 - x2) + (y1 - y2) * (y1 - y2)',
      },
      {
        name: 'cosmoHarmonic',
        args: ['p', 'f'],
        expr: '((p * f) / 1000000000000000000000000) - (p / 1000)',
      },
    ],
    blueprints: [],
    artifacts: [
      // Template 1: Primary Quantum (distance 10^30, speed 10^28 -> 100 ticks flight)
      {
        id: 'QuantaA',
        muted: true,
        items: [
          { kind: 'param', name: 'qEnergyA', initial: 10, formula: 'qEnergyA' },
          { kind: 'param', name: 'vx', initial: '10000000000000000000000000000', formula: 'vx' },
          { kind: 'param', name: 'vy', initial: 0, formula: 'vy' },
          { kind: 'param', name: 'x', initial: 0, formula: 'x + vx' },
          { kind: 'param', name: 'y', initial: 0, formula: 'y + vy' },
          {
            kind: 'param',
            name: 'flux',
            initial: '1000000000000000000000000000',
            formula: 'cosmoHarmonic(x, qEnergyA)',
          },
          { kind: 'param', name: 'age', initial: 0, formula: 'age + 1' },
        ],
        fields: [],
        positionBindings: { x: 'x', y: 'y' },
        lenses: [
          { name: 'Default', r: '56', g: '189', b: '248' },
          { name: 'EnergySpectrum', r: '80', g: '220', b: '255' },
        ],
        lifecycle: {
          spawns: [],
          absorbs: [],
          destroys: [{ id: 'decay_a', conditionExpr: 'age - 140' }],
        },
      },

      // Template 2: Secondary Quantum (distance 10^30, speed 8*10^27 -> 125 ticks flight)
      {
        id: 'QuantaB',
        muted: true,
        items: [
          { kind: 'param', name: 'qEnergyB', initial: 20, formula: 'qEnergyB' },
          { kind: 'param', name: 'vx', initial: '8000000000000000000000000000', formula: 'vx' },
          { kind: 'param', name: 'vy', initial: 0, formula: 'vy' },
          { kind: 'param', name: 'x', initial: 0, formula: 'x + vx' },
          { kind: 'param', name: 'y', initial: 0, formula: 'y + vy' },
          {
            kind: 'param',
            name: 'flux',
            initial: '2000000000000000000000000000',
            formula: 'cosmoHarmonic(x, qEnergyB)',
          },
          { kind: 'param', name: 'age', initial: 0, formula: 'age + 1' },
        ],
        fields: [],
        positionBindings: { x: 'x', y: 'y' },
        lenses: [
          { name: 'Default', r: '244', g: '114', b: '182' },
          { name: 'EnergySpectrum', r: '255', g: '140', b: '60' },
        ],
        lifecycle: {
          spawns: [],
          absorbs: [],
          destroys: [{ id: 'decay_b', conditionExpr: 'age - 160' }],
        },
      },

      // Stage 1: 10 Primary Emitters at x = -10^30
      ...Array.from({ length: 10 }, (_, idx): ArtifactSpec => {
        const yStr = `${(idx * 2 - 9)}00000000000000000000000000000`;
        const num = String(idx + 1).padStart(2, '0');
        return {
          id: `Emitter_${num}`,
          items: [
            { kind: 'param', name: 'x', initial: '-1000000000000000000000000000000', formula: 'x' },
            { kind: 'param', name: 'y', initial: yStr, formula: 'y' },
          ],
          fields: [],
          positionBindings: { x: 'x', y: 'y' },
          lenses: [
            { name: 'Default', r: '250', g: '204', b: '21' },
            { name: 'EnergySpectrum', r: '250', g: '204', b: '21' },
          ],
          lifecycle: {
            spawns: [
              {
                id: 'fire_cosmo_a',
                conditionExpr: '1',
                payloads: [
                  {
                    templateArtifactId: 'QuantaA',
                    initBindings: {
                      x: 'self.x',
                      y: 'self.y',
                      vx: '10000000000000000000000000000',
                    },
                  },
                  {
                    templateArtifactId: 'QuantaA',
                    initBindings: {
                      x: 'self.x',
                      y: 'self.y',
                      vx: '12000000000000000000000000000',
                    },
                  },
                ],
              },
            ],
            absorbs: [],
            destroys: [],
          },
        };
      }),

      // Stage 2: 10 Relay Transceivers at x = 0 (capture radius = 3 * 10^28 -> r^2 = 9 * 10^56)
      ...Array.from({ length: 10 }, (_, idx): ArtifactSpec => {
        const yStr = `${(idx * 2 - 9)}00000000000000000000000000000`;
        const num = String(idx + 1).padStart(2, '0');
        return {
          id: `Relay_${num}`,
          items: [
            { kind: 'param', name: 'x', initial: 0, formula: 'x' },
            { kind: 'param', name: 'y', initial: yStr, formula: 'y' },
            { kind: 'param', name: 'discharge', initial: 0, formula: 'buffer / 20' },
            { kind: 'param', name: 'buffer', initial: 0, formula: 'buffer - discharge * 20' },
          ],
          fields: [],
          positionBindings: { x: 'x', y: 'y' },
          lenses: [
            { name: 'Default', r: '168', g: '85', b: '247' },
            { name: 'EnergySpectrum', r: 'buffer * 12', g: '100', b: '255' },
          ],
          lifecycle: {
            spawns: [
              {
                id: 'relay_fire_b',
                conditionExpr: 'discharge',
                payloads: [
                  {
                    templateArtifactId: 'QuantaB',
                    initBindings: {
                      x: 'self.x',
                      y: 'self.y',
                      vx: '8000000000000000000000000000',
                    },
                  },
                  {
                    templateArtifactId: 'QuantaB',
                    initBindings: {
                      x: 'self.x',
                      y: 'self.y',
                      vx: '10000000000000000000000000000',
                    },
                  },
                ],
              },
            ],
            absorbs: [
              {
                id: 'absorb_a',
                requiredTargetParams: ['qEnergyA'],
                conditionExpr:
                  '30000000000000000000000000000 * 30000000000000000000000000000 - distSq2D(self.x, self.y, target.x, target.y)',
                destroySelf: false,
                absorberEffects: {
                  buffer: 'self.buffer + target.qEnergyA',
                },
              },
            ],
            destroys: [],
          },
        };
      }),

      // Stage 3: 10 Final Collectors at x = +10^30
      ...Array.from({ length: 10 }, (_, idx): ArtifactSpec => {
        const yStr = `${(idx * 2 - 9)}00000000000000000000000000000`;
        const num = String(idx + 1).padStart(2, '0');
        return {
          id: `FinalCollector_${num}`,
          items: [
            { kind: 'param', name: 'x', initial: '1000000000000000000000000000000', formula: 'x' },
            { kind: 'param', name: 'y', initial: yStr, formula: 'y' },
            { kind: 'param', name: 'totalCharge', initial: 0, formula: 'totalCharge' },
          ],
          fields: [],
          positionBindings: { x: 'x', y: 'y' },
          lenses: [
            { name: 'Default', r: '52', g: '211', b: '153' },
            { name: 'EnergySpectrum', r: 'totalCharge / 20', g: '255', b: '120' },
          ],
          lifecycle: {
            spawns: [],
            absorbs: [
              {
                id: 'absorb_b',
                requiredTargetParams: ['qEnergyB'],
                conditionExpr:
                  '30000000000000000000000000000 * 30000000000000000000000000000 - distSq2D(self.x, self.y, target.x, target.y)',
                destroySelf: false,
                absorberEffects: {
                  totalCharge: 'self.totalCharge + target.qEnergyB',
                },
              },
            ],
            destroys: [],
          },
        };
      }),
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
