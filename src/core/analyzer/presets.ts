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
      id: 'guide_01_ballistic_intercept',
      title: '[Easy] Guide 01: Ballistic Intercept',
      dimension: '2D',
      profile: 'Axioma_16_32',
      allowCutoff: false,
      maxTicks: 200,
      locks: {
        canAddArtifacts: false,
        canRemoveArtifacts: false,
        canAddMacros: true,
        canAddBlueprints: false,
        artifacts: [
          {
            artifactId: 'Target',
            mode: 'readonly',
            canRemove: false,
          },
          {
            artifactId: 'Interceptor',
            mode: 'partial',
            canRemove: false,
            editableInitials: ['vx'],
            editableFormulas: ['vy'],
            canAddItems: false,
            canEditFields: false,
            canEditLifecycle: false,
          },
        ],
      },
      conditions: [
        {
          type: 'event_count',
          label: 'Capture Target',
          eventType: 'absorbed',
          actorId: 'Interceptor',
          minCount: 1,
        },
        {
          type: 'param_threshold',
          label: 'Absorb Target Energy >= 100',
          artifactId: 'Interceptor',
          paramName: 'energy',
          minValue: 100n,
          visual: {
            shape: 'circle',
            cx: 200n,
            cy: 100n,
            radius: 16n,
          },
        },
      ],
    },
    description:
      'Target rises vertically at x = 200 with constant velocity vy = 2. Configure Interceptor initial horizontal velocity (vx) and vertical acceleration formula (vy) to intercept Target at t = 100.',
    hints: [
      'Target starts at (200, -100) and moves by +2 per tick, reaching (200, 100) at t = 100.',
      'Interceptor starts at (-200, -100). To cross Δx = 400 in 100 ticks, set initial vx = 4.',
      'For Interceptor to climb Δy = 200 in 100 ticks at constant speed, set vy = 2 (or add gravity vy - 1 with higher initial vy).',
    ],
    macros: [],
    blueprints: [],
    artifacts: [
      {
        id: 'Target',
        items: [
          { kind: 'param', name: 'energy', initial: 0, formula: 'energy + 1' },
          { kind: 'param', name: 'x', initial: 200, formula: 'x' },
          { kind: 'param', name: 'vy', initial: 2, formula: 'vy' },
          { kind: 'param', name: 'y', initial: -100, formula: 'y + vy' },
        ],
        fields: [],
        positionBindings: { x: 'x', y: 'y' },
        lenses: [{ name: 'Default', r: '244', g: '114', b: '182' }],
        lifecycle: { spawns: [], absorbs: [], destroys: [] },
      },
      {
        id: 'Interceptor',
        items: [
          { kind: 'param', name: 'energy', initial: 0, formula: 'energy' },
          { kind: 'param', name: 'vx', initial: 1, formula: 'vx' },
          { kind: 'param', name: 'x', initial: -200, formula: 'x + vx' },
          { kind: 'param', name: 'vy', initial: 0, formula: 'vy' },
          { kind: 'param', name: 'y', initial: -100, formula: 'y + vy' },
        ],
        fields: [],
        positionBindings: { x: 'x', y: 'y' },
        lenses: [{ name: 'Default', r: '56', g: '189', b: '248' }],
        lifecycle: {
          spawns: [],
          absorbs: [
            {
              id: 'capture_target',
              requiredTargetParams: ['energy'],
              conditionExpr: '8 - ((self.x - target.x) * (self.x - target.x) + (self.y - target.y) * (self.y - target.y))',
              destroySelf: false,
              absorberEffects: {
                energy: 'self.energy + target.energy',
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
      id: 'guide_02_thermal_equilibrium',
      title: '[Easy] Guide 02: Thermal Equilibrium',
      dimension: '2D',
      profile: 'Axioma_16_32',
      allowCutoff: false,
      maxTicks: 250,
      locks: {
        canAddArtifacts: false,
        canRemoveArtifacts: false,
        canAddMacros: true,
        canAddBlueprints: false,
        artifacts: [
          {
            artifactId: 'Heater',
            mode: 'readonly',
            canRemove: false,
          },
          {
            artifactId: 'ReactorCore',
            mode: 'partial',
            canRemove: false,
            editableInitials: [],
            editableFormulas: ['cooling'],
            canAddItems: false,
            canEditFields: false,
            canEditLifecycle: false,
          },
        ],
      },
      conditions: [
        {
          type: 'param_range_hold',
          label: 'Hold Core Temp in [80..120] for 120 ticks',
          artifactId: 'ReactorCore',
          paramName: 'temp',
          minValue: 80n,
          maxValue: 120n,
          holdTicks: 120,
          visual: {
            shape: 'band_y',
            min: 80n,
            max: 120n,
          },
        },
        {
          type: 'max_energy',
          label: 'Total Action Energy <= 2200',
          maxTotalEnergy: 2200n,
        },
      ],
    },
    description:
      'Heater pumps thermal flux into ReactorCore every tick. Write an efficient feedback formula for "cooling" in ReactorCore to stabilize temperature inside the target band [80..120] for 120 consecutive ticks within the energy budget.',
    hints: [
      'Heater injects +12 heat every tick into ReactorCore.temp.',
      'To stabilize around temp = 100, make cooling proportional to temperature: e.g. (temp * 12) / 100 or temp / 8.',
      'Keep the formula concise to stay under the 2200 Action Energy limit (enable Trails in HUD to trace the temperature curve).',
    ],
    macros: [],
    blueprints: [],
    artifacts: [
      {
        id: 'Heater',
        items: [
          { kind: 'param', name: 'heatOutput', initial: 12, formula: 'heatOutput' },
          { kind: 'param', name: 'x', initial: -220, formula: 'x' },
          { kind: 'param', name: 'y', initial: 100, formula: 'y' },
        ],
        fields: [
          {
            name: 'ThermalRadiation',
            targetParam: 'temp',
            formula: 'self.heatOutput',
          },
        ],
        positionBindings: { x: 'x', y: 'y' },
        lenses: [{ name: 'Default', r: '251', g: '146', b: '60' }],
        lifecycle: { spawns: [], absorbs: [], destroys: [] },
      },
      {
        id: 'ReactorCore',
        items: [
          { kind: 'param', name: 'cooling', initial: 0, formula: '0' },
          { kind: 'param', name: 'temp', initial: 20, formula: 'temp - cooling' },
          { kind: 'param', name: 'scanX', initial: -180, formula: 'scanX + 2' },
        ],
        fields: [],
        positionBindings: { x: 'scanX', y: 'temp' },
        lenses: [{ name: 'Default', r: '56', g: '189', b: '248' }],
        lifecycle: { spawns: [], absorbs: [], destroys: [] },
      },
    ],
  },
  {
    level: {
      id: 'guide_03_harmonic_oscillator',
      title: '[Easy] Guide 03: Harmonic Oscillator',
      dimension: '2D',
      profile: 'Axioma_16_32',
      allowCutoff: false,
      maxTicks: 240,
      locks: {
        canAddArtifacts: false,
        canRemoveArtifacts: false,
        canAddMacros: true,
        canAddBlueprints: false,
        artifacts: [
          {
            artifactId: 'Oscillator',
            mode: 'partial',
            canRemove: false,
            editableInitials: ['vy', 'y'],
            editableFormulas: ['vy', 'y'],
            canAddItems: false,
            canEditFields: false,
            canEditLifecycle: false,
          },
        ],
      },
      conditions: [
        {
          type: 'oscillation',
          label: 'Complete >= 5 full oscillations across y = 0',
          artifactId: 'Oscillator',
          paramName: 'y',
          pivotValue: 0n,
          minCycles: 5,
          visual: {
            shape: 'line_y',
            value: 0n,
          },
        },
        {
          type: 'param_delta',
          label: 'Amplitude reach |Δy| >= 80',
          artifactId: 'Oscillator',
          paramName: 'y',
          minAbsDelta: 80n,
        },
      ],
    },
    description:
      'Construct an arithmetic harmonic oscillator around y = 0. Configure initial state and equations for velocity (vy) and position (y) so that y completes at least 5 full oscillation cycles with amplitude >= 80.',
    hints: [
      'Hooke’s law in discrete ticks: restoring acceleration is proportional to -y (e.g. vy - y / 16).',
      'Watch execution order: vy is evaluated first (using previous y), then y = y + vy uses the newly updated vy (symplectic Euler — preserves energy!).',
      'Start with y = 100, vy = 0 and set vy = vy - y / 16 (or y / 12) to complete 5+ cycles within 240 ticks.',
    ],
    macros: [],
    blueprints: [],
    artifacts: [
      {
        id: 'Oscillator',
        items: [
          { kind: 'param', name: 'vy', initial: 0, formula: 'vy' },
          { kind: 'param', name: 'y', initial: 20, formula: 'y + vy' },
          { kind: 'param', name: 'scanX', initial: -220, formula: 'scanX + 2' },
        ],
        fields: [],
        positionBindings: { x: 'scanX', y: 'y' },
        lenses: [{ name: 'Default', r: '168', g: '85', b: '247' }],
        lifecycle: { spawns: [], absorbs: [], destroys: [] },
      },
    ],
  },
  {
    level: {
      id: 'guide_04_black_box_orbit',
      title: '[Easy] Guide 04: Black Box Anomaly',
      dimension: '2D',
      profile: 'Axioma_32_64',
      allowCutoff: false,
      maxTicks: 260,
      initialZoom: 10n,
      locks: {
        canAddArtifacts: true,
        canRemoveArtifacts: true,
        canAddMacros: true,
        canAddBlueprints: true,
        maxArtifacts: 4,
        artifacts: [
          {
            artifactId: 'Anomaly',
            mode: 'sealed',
            canRemove: false,
            hideInitials: true,
            hideFormulas: true,
          },
          {
            artifactId: 'Probe',
            mode: 'partial',
            canRemove: false,
            editableInitials: ['vx', 'vy'],
            editableFormulas: [],
            canAddItems: false,
            canEditFields: false,
            canEditLifecycle: false,
          },
        ],
      },
      conditions: [
        {
          type: 'param_range_hold',
          label: 'Stabilize Probe orbit r^2 in [1690000..3610000] for 150 ticks',
          artifactId: 'Probe',
          paramName: 'orbitR2',
          minValue: 1690000n,
          maxValue: 3610000n,
          holdTicks: 150,
          visual: {
            shape: 'ring',
            cx: 0n,
            cy: 0n,
            minRadius: 1300n,
            maxRadius: 1900n,
          },
        },
        {
          type: 'oscillation',
          label: 'Complete >= 2 full orbital revolutions (y crossings)',
          artifactId: 'Probe',
          paramName: 'y',
          pivotValue: 0n,
          minCycles: 2,
        },
      ],
    },
    description:
      'A sealed "Anomaly" exerts a hidden central force field (invisible in Default lens). Switch to the "FieldScanner" lens, observe how Probe accelerates on Step +1, deduce the central force law, and set Probe’s initial orbital velocity (vx, vy) to hold a stable orbit inside the ring.',
    hints: [
      'Switch the HUD Lens selector from "Default" to "FieldScanner" to reveal the hidden Anomaly at (0, 0).',
      'Probe starts at (1600, 0). Step +1 tick and check how vx changes: vx shifts by -16 (since -1600 / 100 = -16).',
      'For a circular orbit of radius R = 1600 under central acceleration a = -R / 100 (ω² = 1/100 => ω = 1/10), set tangential velocity vy = R * ω = 1600 / 10 = 160 (with vx = 0).',
    ],
    macros: [],
    blueprints: [],
    artifacts: [
      {
        id: 'Anomaly',
        items: [
          { kind: 'param', name: 'x', initial: 0, formula: 'x' },
          { kind: 'param', name: 'y', initial: 0, formula: 'y' },
          { kind: 'param', name: 'fieldGain', initial: 100, formula: 'fieldGain' },
        ],
        fields: [
          {
            name: 'CentralPullX',
            targetParam: 'vx',
            formula: '((self.x - target.x) / self.fieldGain) - (target.vx / 64)',
          },
          {
            name: 'CentralPullY',
            targetParam: 'vy',
            formula: '((self.y - target.y) / self.fieldGain) - (target.vy / 64)',
          },
        ],
        positionBindings: { x: 'x', y: 'y' },
        lenses: [
          { name: 'Default', r: '0', g: '0', b: '0' },
          { name: 'FieldScanner', r: '168', g: '85', b: '247' },
        ],
        lifecycle: { spawns: [], absorbs: [], destroys: [] },
      },
      {
        id: 'Probe',
        items: [
          { kind: 'param', name: 'vx', initial: 0, formula: 'vx' },
          { kind: 'param', name: 'x', initial: 1600, formula: 'x + vx' },
          { kind: 'param', name: 'vy', initial: 40, formula: 'vy' },
          { kind: 'param', name: 'y', initial: 0, formula: 'y + vy' },
          { kind: 'param', name: 'orbitR2', initial: 2560000, formula: 'x * x + y * y' },
        ],
        fields: [],
        positionBindings: { x: 'x', y: 'y' },
        lenses: [
          { name: 'Default', r: '56', g: '189', b: '248' },
          { name: 'FieldScanner', r: '52', g: '211', b: '153' },
        ],
        lifecycle: { spawns: [], absorbs: [], destroys: [] },
      },
    ],
  },
  {
    level: {
      id: 'guide_05_elliptical_trajectory',
      title: '[Medium] Guide 05: Autonomous Elliptical Trajectory',
      dimension: '2D',
      profile: 'Axioma_32_64',
      allowCutoff: false,
      maxTicks: 260,
      initialZoom: 10n,
      locks: {
        canAddArtifacts: false,
        canRemoveArtifacts: false,
        canAddMacros: true,
        canAddBlueprints: false,
        artifacts: [
          {
            artifactId: 'Craft',
            mode: 'partial',
            canRemove: false,
            editableInitials: ['vx', 'x', 'vy', 'y'],
            editableFormulas: ['vx', 'x', 'vy', 'y'],
            canAddItems: false,
            canEditFields: false,
            canEditLifecycle: false,
          },
        ],
      },
      conditions: [
        {
          type: 'param_range_hold',
          label: 'Hold elliptical invariant (x^2 + 4*y^2) in [4200000..7500000] for 160 ticks',
          artifactId: 'Craft',
          paramName: 'ellipseMetric',
          minValue: 4200000n,
          maxValue: 7500000n,
          holdTicks: 160,
          visual: {
            shape: 'ellipse_ring',
            cx: 0n,
            cy: 0n,
            minRx: 2050n,
            minRy: 1025n,
            maxRx: 2740n,
            maxRy: 1370n,
          },
        },
        {
          type: 'oscillation',
          label: 'Complete >= 3 full X oscillations',
          artifactId: 'Craft',
          paramName: 'x',
          pivotValue: 0n,
          minCycles: 3,
        },
        {
          type: 'oscillation',
          label: 'Complete >= 3 full Y oscillations',
          artifactId: 'Craft',
          paramName: 'y',
          pivotValue: 0n,
          minCycles: 3,
        },
      ],
    },
    description:
      'Program an autonomous 2:1 elliptical orbit (semi-major axis a ≈ 2400 along X, semi-minor axis b ≈ 1200 along Y) inside the target elliptical corridor around (0, 0).',
    hints: [
      'An ellipse with a = 2400 and b = 1200 consists of two orthogonal harmonic oscillators with the SAME frequency ω, phase-shifted by 90°.',
      'Use symplectic Euler with ω² = 1/64 (ω = 1/8): vx = vx - x / 64, x = x + vx, vy = vy - y / 64, y = y + vy.',
      'At t = 0, place Craft at the right vertex (x = 2400, vx = 0, y = 0) and set tangential vertical velocity vy = b * ω = 1200 / 8 = 150.',
    ],
    macros: [],
    blueprints: [],
    artifacts: [
      {
        id: 'Craft',
        items: [
          { kind: 'param', name: 'vx', initial: 0, formula: 'vx' },
          { kind: 'param', name: 'x', initial: 2400, formula: 'x + vx' },
          { kind: 'param', name: 'vy', initial: 0, formula: 'vy' },
          { kind: 'param', name: 'y', initial: 0, formula: 'y + vy' },
          {
            kind: 'param',
            name: 'ellipseMetric',
            initial: 5760000,
            formula: 'x * x + 4 * y * y',
          },
        ],
        fields: [],
        positionBindings: { x: 'x', y: 'y' },
        lenses: [{ name: 'Default', r: '56', g: '189', b: '248' }],
        lifecycle: { spawns: [], absorbs: [], destroys: [] },
      },
    ],
  },
  {
    level: {
      id: 'guide_06_dc_power_supply',
      title: '[Medium] Guide 06: AC-to-DC Power Supply',
      dimension: '2D',
      profile: 'Axioma_16_32',
      allowCutoff: false,
      maxTicks: 240,
      locks: {
        canAddArtifacts: false,
        canRemoveArtifacts: false,
        canAddMacros: true,
        canAddBlueprints: false,
        artifacts: [
          {
            artifactId: 'SignalSource',
            mode: 'readonly',
            canRemove: false,
          },
          {
            artifactId: 'Rectifier',
            mode: 'partial',
            canRemove: false,
            editableInitials: [],
            editableFormulas: ['isPos', 'rectified', 'dcOut'],
            canAddItems: false,
            canEditFields: false,
            canEditLifecycle: false,
          },
        ],
      },
      conditions: [
        {
          type: 'param_range_hold',
          label: 'Stabilize DC output in [75..105] for 120 ticks',
          artifactId: 'Rectifier',
          paramName: 'dcOut',
          minValue: 75n,
          maxValue: 105n,
          holdTicks: 120,
          visual: {
            shape: 'band_y',
            min: 75n,
            max: 105n,
          },
        },
        {
          type: 'param_delta',
          label: 'Charge capacitor from 0 (ΔdcOut >= 80)',
          artifactId: 'Rectifier',
          paramName: 'dcOut',
          minAbsDelta: 80n,
        },
      ],
    },
    description:
      'Convert alternating current (SignalSource, -120..+120) into smooth direct current (dcOut in [75..105]) using three simple stages: polarity detector (isPos), full-wave rectifier (rectified), and smoothing capacitor (dcOut).',
    hints: [
      'Stage 1 (Polarity): (input + 1000) / 1000 evaluates to 1 when input >= 0, and 0 when input < 0.',
      'Stage 2 (Rectifier): using isPos, write input * (isPos + isPos - 1) to flip negative waves into positive pulses.',
      'Stage 3 (Capacitor filter): smooth out pulses toward rectified using exponential relaxation: dcOut + (rectified - dcOut) / 12.',
    ],
    macros: [],
    blueprints: [],
    artifacts: [
      {
        id: 'SignalSource',
        items: [
          { kind: 'param', name: 'vy', initial: 0, formula: 'vy - signal / 16' },
          { kind: 'param', name: 'signal', initial: 140, formula: 'signal + vy' },
          { kind: 'param', name: 'scanX', initial: -220, formula: 'scanX + 2' },
        ],
        fields: [
          {
            name: 'ACBus',
            targetParam: 'input',
            formula: 'self.signal - target.input',
          },
        ],
        positionBindings: { x: 'scanX', y: 'signal' },
        lenses: [{ name: 'Default', r: '251', g: '146', b: '60' }],
        lifecycle: { spawns: [], absorbs: [], destroys: [] },
      },
      {
        id: 'Rectifier',
        items: [
          { kind: 'param', name: 'input', initial: 140, formula: 'input' },
          { kind: 'param', name: 'isPos', initial: 1, formula: '0' },
          { kind: 'param', name: 'rectified', initial: 140, formula: '0' },
          { kind: 'param', name: 'dcOut', initial: 0, formula: 'dcOut' },
          { kind: 'param', name: 'scanX', initial: -220, formula: 'scanX + 2' },
        ],
        fields: [],
        positionBindings: { x: 'scanX', y: 'dcOut' },
        lenses: [{ name: 'Default', r: '56', g: '189', b: '248' }],
        lifecycle: { spawns: [], absorbs: [], destroys: [] },
      },
    ],
  },
  {
    level: {
      id: 'guide_07_quantum_fuel_relay',
      title: '[Hard] Guide 07: Quantum Fuel Relay',
      dimension: '2D',
      profile: 'Axioma_16_32',
      allowCutoff: false,
      maxTicks: 260,
      locks: {
        canAddArtifacts: true,
        canRemoveArtifacts: true,
        canAddMacros: true,
        canAddBlueprints: true,
        maxArtifacts: 7,
        artifacts: [
          {
            artifactId: 'Beacon',
            mode: 'partial',
            canRemove: false,
            editableInitials: [],
            editableFormulas: [],
            canAddItems: true,
            canEditFields: false,
            canEditLifecycle: true,
          },
          {
            artifactId: 'Harvester',
            mode: 'readonly',
            canRemove: false,
          },
          {
            artifactId: 'FuelCell_1',
            mode: 'readonly',
            canRemove: false,
          },
          {
            artifactId: 'FuelCell_2',
            mode: 'readonly',
            canRemove: false,
          },
          {
            artifactId: 'FuelCell_3',
            mode: 'readonly',
            canRemove: false,
          },
          {
            artifactId: 'FuelCell_4',
            mode: 'readonly',
            canRemove: false,
          },
        ],
      },
      conditions: [
        {
          type: 'param_threshold',
          label: 'Deliver total fuel >= 100 to Harvester',
          artifactId: 'Harvester',
          paramName: 'harvested',
          minValue: 100n,
          visual: {
            shape: 'circle',
            cx: 200n,
            cy: 100n,
            radius: 20n,
          },
        },
        {
          type: 'event_count',
          label: 'Complete >= 8 total absorptions (4 fuel + 4 deliveries)',
          eventType: 'absorbed',
          minCount: 8,
        },
        {
          type: 'entity_count',
          label: 'Clean universe: only Beacon & Harvester remain (pop = 2 for 15 ticks)',
          minCount: 2,
          maxCount: 2,
          holdTicks: 15,
        },
      ],
    },
    description:
      'Four FuelCells (25 energy each) lie along the path from Beacon (-200, -100) to Harvester (200, 100). Build ONE muted carrier template from scratch, spawn it from Beacon, pick up at most ONE FuelCell per carrier (using a state flag), deliver the payload to Harvester (which absorbs objects with "cargo"), and ensure all carriers clean up so only 2 entities remain.',
    hints: [
      'Create 1 muted carrier artifact (max 7 total artifacts allowed). Give it: cargo (init 0), loaded (init 0), x (init -200), y (init -100), and age (formula: age + 1).',
      'Fly along the line from (-200, -100) to (200, 100): e.g. x = x + 4, y = y + 2 (takes 100 ticks). Add a Destroy rule (age - 115) so extra carriers vanish after delivery.',
      'In Carrier -> Lifecycle -> Absorbs, target "fuelValue" with condition: "(1 - self.loaded) * (144 - ((self.x - target.x)*(self.x - target.x) + (self.y - target.y)*(self.y - target.y)))", setting cargo = self.cargo + target.fuelValue and loaded = 1.',
      'Harvester automatically absorbs any entity carrying "cargo" within radius 20 and adds target.cargo to Harvester.harvested. Trigger Carrier spawns in Beacon using "pulse" (fires every 20 ticks).',
      'Add a shot counter parameter inside Beacon (e.g. "shots", initial 0, formula: shots + pulse) and use spawn condition "pulse * (4 - shots)" so Beacon stops firing after 4 launches, letting the universe settle back to 2 entities.',
    ],
    macros: [],
    blueprints: [],
    artifacts: [
      {
        id: 'Beacon',
        items: [
          { kind: 'param', name: 'x', initial: -200, formula: 'x' },
          { kind: 'param', name: 'y', initial: -100, formula: 'y' },
          { kind: 'param', name: 'timer', initial: 0, formula: 'timer + 1' },
          { kind: 'param', name: 'pulse', initial: 0, formula: '(timer / 20) - ((timer - 1) / 20)' },
        ],
        fields: [],
        positionBindings: { x: 'x', y: 'y' },
        lenses: [{ name: 'Default', r: '168', g: '85', b: '247' }],
        lifecycle: { spawns: [], absorbs: [], destroys: [] },
      },
      {
        id: 'Harvester',
        items: [
          { kind: 'param', name: 'harvested', initial: 0, formula: 'harvested' },
          { kind: 'param', name: 'x', initial: 200, formula: 'x' },
          { kind: 'param', name: 'y', initial: 100, formula: 'y' },
        ],
        fields: [],
        positionBindings: { x: 'x', y: 'y' },
        lenses: [{ name: 'Default', r: '52', g: '211', b: '153' }],
        lifecycle: {
          spawns: [],
          absorbs: [
            {
              id: 'deliver_cargo',
              requiredTargetParams: ['cargo'],
              conditionExpr:
                '400 - ((self.x - target.x) * (self.x - target.x) + (self.y - target.y) * (self.y - target.y))',
              destroySelf: false,
              absorberEffects: {
                harvested: 'self.harvested + target.cargo',
              },
            },
          ],
          destroys: [],
        },
      },
      ...Array.from({ length: 4 }, (_, idx): ArtifactSpec => ({
        id: `FuelCell_${idx + 1}`,
        items: [
          { kind: 'param', name: 'fuelValue', initial: 25, formula: 'fuelValue' },
          { kind: 'param', name: 'x', initial: -120 + idx * 80, formula: 'x' },
          { kind: 'param', name: 'y', initial: -60 + idx * 40, formula: 'y' },
        ],
        fields: [],
        positionBindings: { x: 'x', y: 'y' },
        lenses: [{ name: 'Default', r: '250', g: '204', b: '21' }],
        lifecycle: { spawns: [], absorbs: [], destroys: [] },
      })),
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
    conditions: [],
  };
}
