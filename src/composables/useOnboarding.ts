/**
 * Interactive onboarding tour state, step definitions, and localStorage persistence.
 */

import { computed, ref } from 'vue';
import type { LevelSpec } from '../core/analyzer/level';

export interface TourContext {
  artifactCount: number;
  itemCount: number;
  blockInstanceCount: number;
  macroCount: number;
  blueprintCount: number;
  tick: number;
  isRunning: boolean;
}

export interface TourStep {
  id: string;
  targetSelector: string;
  alsoRevealSelectors?: Array<string>; // Additional transparent cutouts
  title: string;
  text: string;
  placement: 'right' | 'bottom' | 'left';
  canAdvance?: (ctx: TourContext) => boolean;
}

const STORAGE_KEY = 'axioma_onboarding_dismissed_v1';

export const ONBOARDING_LEVEL: LevelSpec = {
  id: 'onboarding_void',
  title: '00. First Axiom (Tutorial)',
  dimension: '2D',
  profile: 'Axioma_32_64',
  allowCutoff: true,
  maxTicks: 999999,
  lockedArtifacts: [],
  conditions: [],
};

export const TOUR_STEPS: Array<TourStep> = [
  {
    id: 'step_1_create_artifact',
    targetSelector: '[data-tour="add-artifact-btn"]',
    title: '1. Create Matter from Vacuum',
    text: 'Everything begins in an empty void. Click "+ Artifact" to instantiate your first entity. Notice it appears at coordinates (0, 0) in the center of the viewport.',
    placement: 'right',
    canAdvance: (ctx) => ctx.artifactCount > 0,
  },
  {
    id: 'step_2_render_outputs',
    targetSelector: '[data-tour="artifact-outputs"]',
    alsoRevealSelectors: ['[data-tour="canvas-center"]'],
    title: '2. Direct Render Projections',
    text: 'The simulation core has no built-in position or color slots. Try typing numbers directly into Render Position Bindings (e.g. X = 80, Y = -40) and Lens RGB (e.g. R = 255, G = 100) to see the dot move and change color immediately.',
    placement: 'right',
  },
  {
    id: 'step_3_create_parameter',
    targetSelector: '[data-tour="artifact-execution"]',
    alsoRevealSelectors: ['[data-tour="canvas-center"]'],
    title: '3. Add a State Parameter',
    text: 'Click "+ Param" to give your artifact real memory between ticks. Rename it to "x", set initial = 50, and keep its formula as "x". Notice that the dot on the canvas has not moved yet—parameters are pure numbers until bound to render outputs.',
    placement: 'right',
    canAdvance: (ctx) => ctx.itemCount > 0,
  },
  {
    id: 'step_4_bind_parameter',
    targetSelector: '[data-tour="artifact-outputs"]',
    alsoRevealSelectors: ['[data-tour="canvas-center"]'],
    title: '4. Bind State to Render & Formulas',
    text: 'Now connect your parameter to the visuals! Type "x" into Render Position X and use an arithmetic formula like "x * 3" in Lens R (use Ctrl+Space for autocomplete). The dot immediately jumps to x = 50 and lights up!',
    placement: 'right',
  },
  {
    id: 'step_5_run_static',
    targetSelector: '[data-tour="hud-playback"]',
    alsoRevealSelectors: ['[data-tour="canvas-center"]'],
    title: '5. Seal Laws & Run (Static Equilibrium)',
    text: 'Press "▶ Run" or "Step +1". Notice that ticks advance and Action Energy accumulates, yet the particle stays still because its formula is "x = x". Click "↺ Reset" when ready to edit again, then press Next.',
    placement: 'bottom',
    canAdvance: (ctx) => ctx.tick > 0,
  },
  {
    id: 'step_6_first_dynamics',
    targetSelector: '[data-tour="artifact-execution"]',
    alsoRevealSelectors: ['[data-tour="hud-playback"]', '[data-tour="canvas-center"]'],
    title: '6. First Dynamics (Uniform Motion)',
    text: 'Ensure simulation is reset to t=0, then change your "x" formula to "x + 2". Press "▶ Run" in the top bar: with no built-in "dt", the particle now moves 2 quanta per tick! Click "↺ Reset" before moving on.',
    placement: 'right',
    canAdvance: (ctx) => ctx.tick > 0,
  },
  {
    id: 'step_7_harmonic_oscillator',
    targetSelector: '[data-tour="artifact-execution"]',
    alsoRevealSelectors: ['[data-tour="hud-playback"]', '[data-tour="canvas-center"]'],
    title: '7. First Harmonic Oscillator',
    text: 'Click "+ Param" to add velocity "vx" (initial = 0) and move it ABOVE "x" with ↑. Set "vx = vx - (x / 16)" and "x = x + vx". Top-down priority lets "x" read the updated "vx" in the same tick—press Run to watch a pure harmonic oscillation!',
    placement: 'right',
    canAdvance: (ctx) => ctx.itemCount >= 2 && ctx.tick > 0,
  },
  {
    id: 'step_8_zoom_scale',
    targetSelector: '[data-tour="hud-zoom"]',
    alsoRevealSelectors: ['[data-tour="artifact-execution"]', '[data-tour="canvas-center"]'],
    title: '8. Cosmic Scales & Camera Pan/Zoom',
    text: 'Reset to t=0 and set initial "x = 1500" so the particle leaves the screen. Use the "-" button (or mouse wheel) to scale 1px up to huge register values, drag the canvas to pan, and click "⌖ 0,0" to re-center.',
    placement: 'bottom',
  },
  {
    id: 'step_9_create_macro',
    targetSelector: '[data-tour="macros-panel"]',
    alsoRevealSelectors: ['[data-tour="canvas-center"]'],
    title: '9. Define a Pure Macro',
    text: 'Click "+ Macro" to create a stateless helper function. Name it "sq", set arguments to "a", and formula to "a * a". Macros are pure arithmetic expressions expanded directly into your formulas.',
    placement: 'right',
    canAdvance: (ctx) => ctx.macroCount > 0,
  },
  {
    id: 'step_10_use_macro',
    targetSelector: '[data-tour="artifact-full-body"]',
    alsoRevealSelectors: ['[data-tour="hud-playback"]', '[data-tour="canvas-center"]'],
    title: '10. Apply Your Macro in Action',
    text: 'Now use your macro inside the artifact! Try typing "sq(x) / 20" into Render Position Y or Lens G (type "sq" and press Ctrl+Space for autocomplete). Watch how the dot curves parabolically on the canvas!',
    placement: 'right',
  },
  {
    id: 'step_11_create_blueprint',
    targetSelector: '[data-tour="blueprints-panel"]',
    alsoRevealSelectors: ['[data-tour="canvas-center"]'],
    title: '11. Create an "Oscillator" Blueprint',
    text: 'Click "+ Blueprint" and name it "Oscillator". Expand it and add two parameters via "+ Param": "vx" (initial = 0, formula = "vx - (x / 16)") and "x" (initial = 80, formula = "x + vx").',
    placement: 'right',
    canAdvance: (ctx) => ctx.blueprintCount > 0,
  },
  {
    id: 'step_12_attach_and_clean',
    targetSelector: '[data-tour="artifact-full-body"]',
    alsoRevealSelectors: ['[data-tour="hud-playback"]', '[data-tour="canvas-center"]'],
    title: '12. Attach Block & Replace Old Params',
    text: 'Select "Oscillator" in the artifact dropdown, click "+ Block", and rename the instance to "OscX". Bind Render Position X to "OscX.x". Since the block now handles motion, delete your old standalone "vx" and "x" parameters using "×"!',
    placement: 'right',
    canAdvance: (ctx) => ctx.blockInstanceCount >= 1,
  },
  {
    id: 'step_13_reuse_blueprint',
    targetSelector: '[data-tour="artifact-full-body"]',
    alsoRevealSelectors: ['[data-tour="hud-playback"]', '[data-tour="canvas-center"]'],
    title: '13. Reuse Block with Custom Initials',
    text: 'Blocks are reusable templates! Attach "Oscillator" a second time, name it "OscY", and bind Render Position Y to "OscY.x". Click "Init ▼" on "OscY" and override x = -80 (and vx = 5). Press Run to watch a 2D orbit built from two instances of one block!',
    placement: 'right',
    canAdvance: (ctx) => ctx.blockInstanceCount >= 2,
  },
];

const showWelcome = ref(false);
const isTourActive = ref(false);
const currentStepIndex = ref(0);

export function useOnboarding() {
  const currentStep = computed<TourStep | null>(() =>
    isTourActive.value ? TOUR_STEPS[currentStepIndex.value] ?? null : null
  );

  function checkFirstVisit(): boolean {
    const dismissed = localStorage.getItem(STORAGE_KEY) === 'true';
    if (!dismissed) {
      showWelcome.value = true;
      return true;
    }
    return false;
  }

  function startTour(): void {
    showWelcome.value = false;
    currentStepIndex.value = 0;
    isTourActive.value = true;
  }

  function nextStep(): void {
    if (currentStepIndex.value + 1 < TOUR_STEPS.length) {
      currentStepIndex.value++;
    } else {
      finishTour();
    }
  }

  function prevStep(): void {
    if (currentStepIndex.value > 0) {
      currentStepIndex.value--;
    }
  }

  function skipOnce(): void {
    showWelcome.value = false;
    isTourActive.value = false;
  }

  function dismissForever(): void {
    localStorage.setItem(STORAGE_KEY, 'true');
    showWelcome.value = false;
    isTourActive.value = false;
  }

  function finishTour(): void {
    localStorage.setItem(STORAGE_KEY, 'true');
    isTourActive.value = false;
  }

  return {
    showWelcome,
    isTourActive,
    currentStepIndex,
    currentStep,
    totalSteps: TOUR_STEPS.length,
    checkFirstVisit,
    startTour,
    nextStep,
    prevStep,
    skipOnce,
    dismissForever,
    finishTour,
  };
}
