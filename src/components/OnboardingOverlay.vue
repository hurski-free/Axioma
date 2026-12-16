<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { type TourContext, useOnboarding } from '../composables/useOnboarding';

let layoutObserver: ResizeObserver | null = null;

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

const props = defineProps<{
  context: TourContext;
}>();

const emit = defineEmits<{
  tourEnded: [];
}>();

const {
  showWelcome,
  isTourActive,
  currentStepIndex,
  currentStep,
  totalSteps,
  startTour,
  nextStep,
  prevStep,
  skipOnce,
  dismissForever,
  finishTour,
} = useOnboarding();

const targetRect = ref<RectBox | null>(null);
const revealRects = ref<Array<RectBox>>([]);
const stepEverCompleted = ref(false);

const isNextDisabled = computed(() => {
  if (stepEverCompleted.value) return false;
  const step = currentStep.value;
  if (!step || !step.canAdvance) return false;
  return !step.canAdvance(props.context);
});

const backdropClipPath = computed(() => {
  const outer = '0px 0px, 100vw 0px, 100vw 100vh, 0px 100vh, 0px 0px';
  const holes: Array<string> = [];
  if (targetRect.value) holes.push(rectToSubpath(targetRect.value));
  for (const r of revealRects.value) {
    holes.push(rectToSubpath(r));
  }
  if (holes.length === 0) return 'none';
  return `polygon(evenodd, ${outer}, ${holes.join(', ')})`;
});

const tooltipPosition = computed(() => {
  const r = targetRect.value;
  const step = currentStep.value;
  if (!r || !step) {
    return {
      cardStyle: { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' },
      arrowStyle: { display: 'none' },
    };
  }

  const cardWidth = 320;
  const cardHeight = 210;
  const margin = 16;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  if (step.placement === 'right') {
    const rawLeft = r.left + r.width + 16;
    const left = Math.min(vw - cardWidth - margin, Math.max(margin, rawLeft));
    const top = Math.min(vh - cardHeight - margin, Math.max(margin, r.top));
    const arrowTop = Math.min(cardHeight - 24, Math.max(14, r.top + r.height / 2 - top - 6));

    return {
      cardStyle: { top: top + 'px', left: left + 'px' },
      arrowStyle: {
        display: 'block',
        left: '-7px',
        top: arrowTop + 'px',
        transform: 'rotate(-45deg)',
      },
    };
  }

  // placement === 'bottom'
  const rawLeft = r.left + r.width / 2 - cardWidth / 2;
  const left = Math.min(vw - cardWidth - margin, Math.max(margin, rawLeft));
  const top = Math.min(vh - cardHeight - margin, Math.max(margin, r.top + r.height + 16));
  const arrowLeft = Math.min(cardWidth - 24, Math.max(14, r.left + r.width / 2 - left - 6));

  return {
    cardStyle: { top: top + 'px', left: left + 'px' },
    arrowStyle: {
      display: 'block',
      top: '-7px',
      left: arrowLeft + 'px',
      transform: 'rotate(45deg)',
    },
  };
});

function rectToSubpath(r: RectBox): string {
  const x1 = Math.round(r.left);
  const y1 = Math.round(r.top);
  const x2 = Math.round(r.left + r.width);
  const y2 = Math.round(r.top + r.height);
  // Enter from (x1, 0), trace rectangle counter-clockwise, and exit back along the exact same line
  return `${x1}px 0px, ${x1}px ${y1}px, ${x1}px ${y2}px, ${x2}px ${y2}px, ${x2}px ${y1}px, ${x1}px ${y1}px, ${x1}px 0px`;
}

async function updateTargetPosition(): Promise<void> {
  await nextTick();
  const step = currentStep.value;
  if (!step || !isTourActive.value) {
    targetRect.value = null;
    revealRects.value = [];
    return;
  }

  const el = document.querySelector(step.targetSelector) as HTMLElement | null;
  if (!el) {
    targetRect.value = null;
  } else {
    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    const r = el.getBoundingClientRect();
    targetRect.value = {
      top: Math.max(0, r.top - 4),
      left: Math.max(0, r.left - 4),
      width: r.width + 8,
      height: r.height + 8,
    };
  }

  const nextReveals: Array<RectBox> = [];
  for (const sel of step.alsoRevealSelectors ?? []) {
    const revEl = document.querySelector(sel) as HTMLElement | null;
    if (revEl) {
      const rr = revEl.getBoundingClientRect();
      nextReveals.push({
        top: Math.max(0, rr.top - 2),
        left: Math.max(0, rr.left - 2),
        width: rr.width + 4,
        height: rr.height + 4,
      });
    }
  }
  revealRects.value = nextReveals;
}


function handleWindowInteraction(): void {
  if (isTourActive.value) {
    requestAnimationFrame(updateTargetPosition);
  }
}

function handleSkip(): void {
  skipOnce();
  emit('tourEnded');
}

function handleDismiss(): void {
  dismissForever();
  emit('tourEnded');
}

function handleNext(): void {
  if (isNextDisabled.value) return;
  if (currentStepIndex.value + 1 >= totalSteps) {
    finishTour();
    emit('tourEnded');
  } else {
    nextStep();
  }
}

watch(
  [isTourActive, currentStep],
  () => {
    if (isTourActive.value) {
      updateTargetPosition();
    } else {
      targetRect.value = null;
      revealRects.value = [];
    }
  },
  { immediate: true }
);

watch(
  () => props.context,
  (ctx) => {
    const step = currentStep.value;
    if (step?.canAdvance && step.canAdvance(ctx)) {
      stepEverCompleted.value = true;
    }
  },
  { deep: true, immediate: true }
);

watch(currentStep, () => {
  stepEverCompleted.value = false;
  const step = currentStep.value;
  if (step?.canAdvance && step.canAdvance(props.context)) {
    stepEverCompleted.value = true;
  }
});

onMounted(() => {
  window.addEventListener('resize', updateTargetPosition);
  window.addEventListener('scroll', updateTargetPosition, true);
  window.addEventListener('click', handleWindowInteraction, true);

  const pane = document.querySelector('.editor-pane');
  if (pane) {
    layoutObserver = new ResizeObserver(() => updateTargetPosition());
    layoutObserver.observe(pane);
  }
});

onUnmounted(() => {
  window.removeEventListener('resize', updateTargetPosition);
  window.removeEventListener('scroll', updateTargetPosition, true);
  window.removeEventListener('click', handleWindowInteraction, true);
  layoutObserver?.disconnect();
});
</script>

<template>
  <Teleport to="body">
    <!-- 1. Welcome Prompt Modal -->
    <div v-if="showWelcome" class="welcome-backdrop">
      <div class="welcome-card">
        <div class="welcome-badge">WELCOME TO AXIOMA</div>
        <h2>Postulate Your Own Laws of Physics</h2>
        <p>
          In Axioma, there are no built-in gravity, collisions, or time variables. Would you like a
          quick interactive tour of the constructor before entering the Guide Levels?
        </p>
        <div class="welcome-actions">
          <button type="button" class="btn small muted-btn" @click="handleDismiss">
            Don't show again
          </button>
          <button type="button" class="btn small" @click="handleSkip">Skip</button>
          <button type="button" class="btn primary" @click="startTour">Start Tutorial</button>
        </div>
      </div>
    </div>

    <!-- 2. Interactive Cutout Spotlight & Arrow Tooltip Tour -->
    <div v-if="isTourActive && currentStep" class="tour-layer">
      <!-- Single full-screen shield with exact rectangular cutouts -->
      <div class="shield" :style="{ clipPath: backdropClipPath }"></div>

      <!-- Primary spotlight border -->
      <div
        v-if="targetRect"
        class="spotlight-border"
        :style="{
          top: targetRect.top + 'px',
          left: targetRect.left + 'px',
          width: targetRect.width + 'px',
          height: targetRect.height + 'px',
        }"
      ></div>

      <!-- Secondary observation window border -->
      <div
        v-for="(rr, rIdx) in revealRects"
        :key="rIdx"
        class="reveal-border"
        :style="{
          top: rr.top + 'px',
          left: rr.left + 'px',
          width: rr.width + 'px',
          height: rr.height + 'px',
        }"
      ></div>

      <!-- Tooltip Card with Directional Arrow -->
      <div class="tooltip-card" :style="tooltipPosition.cardStyle">
        <div v-if="targetRect" class="arrow" :style="tooltipPosition.arrowStyle"></div>
        <div class="step-meta">
          <span>Step {{ currentStepIndex + 1 }} of {{ totalSteps }}</span>
          <button type="button" class="close-link" @click="handleSkip">Exit Tour</button>
        </div>
        <h3>{{ currentStep.title }}</h3>
        <p>{{ currentStep.text }}</p>
        <div class="tooltip-footer">
          <button
            type="button"
            class="btn tiny"
            :disabled="currentStepIndex === 0"
            @click="prevStep"
          >
            ← Back
          </button>
          <button
            type="button"
            class="btn tiny primary"
            :disabled="isNextDisabled"
            @click="handleNext"
          >
            {{ currentStepIndex + 1 === totalSteps ? 'Finish' : 'Next →' }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.welcome-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(5, 7, 12, 0.84);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 120;
}

.welcome-card {
  width: 460px;
  max-width: 92vw;
  background: #0f131c;
  border: 1px solid #38bdf8;
  border-radius: 10px;
  padding: 22px;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.8);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.welcome-badge {
  font-size: 11px;
  letter-spacing: 1.5px;
  color: #38bdf8;
  font-weight: bold;
}

.welcome-card h2 {
  font-size: 17px;
  color: #f8fafc;
}

.welcome-card p {
  font-size: 13px;
  color: #94a3b8;
  line-height: 1.55;
}

.welcome-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 6px;
}

.muted-btn {
  margin-right: auto;
  color: #64748b;
  border-color: #1e293b;
}

.tour-layer {
  position: fixed;
  inset: 0;
  z-index: 110;
  pointer-events: none;
}

.shield {
  position: fixed;
  inset: 0;
  background: rgba(5, 7, 12, 0.8);
  pointer-events: auto;
  transition: clip-path 0.2s ease;
}

.spotlight-border {
  position: fixed;
  border: 2px solid #38bdf8;
  border-radius: 6px;
  box-shadow: 0 0 18px rgba(56, 189, 248, 0.35);
  pointer-events: none;
}

.reveal-border {
  position: fixed;
  border: 1px dashed rgba(56, 189, 248, 0.55);
  border-radius: 8px;
  pointer-events: none;
}

.tooltip-card {
  position: fixed;
  width: 320px;
  background: #131824;
  border: 1px solid #38bdf8;
  border-radius: 8px;
  padding: 14px;
  box-shadow: 0 16px 36px rgba(0, 0, 0, 0.75);
  display: flex;
  flex-direction: column;
  gap: 8px;
  pointer-events: auto;
  z-index: 115;
}

.arrow {
  position: absolute;
  width: 12px;
  height: 12px;
  background: #131824;
  border-left: 1px solid #38bdf8;
  border-top: 1px solid #38bdf8;
  z-index: 1;
}

.step-meta {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: #38bdf8;
}

.close-link {
  background: none;
  border: none;
  color: #64748b;
  font-family: inherit;
  font-size: 11px;
  cursor: pointer;
  text-decoration: underline;
}

.tooltip-card h3 {
  font-size: 14px;
  color: #f8fafc;
}

.tooltip-card p {
  font-size: 12px;
  color: #cbd5e1;
  line-height: 1.45;
}

.tooltip-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 4px;
}
</style>
