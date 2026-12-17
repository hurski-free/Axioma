<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';

import ConfirmDialog from './components/ConfirmDialog.vue';
import FormulaExpandModal from './components/FormulaExpandModal.vue';
import StatisticModal from './components/StatisticsModal.vue';

import ArtifactCard from './components/ArtifactCard.vue';
import BlockLibraryEditor from './components/BlockLibraryEditor.vue';
import LensManager from './components/LensManager.vue';
import LibraryModal from './components/LibraryModal.vue';
import MacroEditor from './components/MacroEditor.vue';
import ModeSelector from './components/ModeSelector.vue';
import SplitResizer from './components/SplitResizer.vue';
import ViewportCanvas from './components/ViewportCanvas.vue';
import OnboardingOverlay from './components/OnboardingOverlay.vue';

import { useConfirm } from './composables/useConfirm';
import { useLibrary } from './composables/useLibrary';
import { useSimulation } from './composables/useSimulation';
import { useOnboarding, ONBOARDING_LEVEL } from './composables/useOnboarding.ts';

import type { LevelSpec } from './core/analyzer/level';
import { createArchitectSpec, GUIDE_LEVELS } from './core/analyzer/presets';
import type {
  ArtifactSpec,
  BlockBlueprint,
  Dimension,
  MacroDef,
  ProfileId,
} from './core/types';

const initialGuide = GUIDE_LEVELS[0];

const mode = ref<'guide' | 'architect'>('guide');
const selectedGuideId = ref<string>(initialGuide.level.id);
const activeLevel = ref<LevelSpec>(initialGuide.level);
const guideDescription = ref<string>(initialGuide.description);
  const guideHints = ref<Array<string>>([...initialGuide.hints]);

const macros = ref<Array<MacroDef>>(JSON.parse(JSON.stringify(initialGuide.macros)));
const blueprints = ref<Array<BlockBlueprint>>(JSON.parse(JSON.stringify(initialGuide.blueprints)));
const artifacts = ref<Array<ArtifactSpec>>(JSON.parse(JSON.stringify(initialGuide.artifacts)));

const library = useLibrary();
const sim = useSimulation(activeLevel, artifacts, macros, blueprints);
const { ask } = useConfirm();
const onboarding = useOnboarding();

const sidebarWidth = ref(540);
const isSidebarCollapsed = ref(false);

const showLibrary = ref(false);
const showStatisticModal = ref(false);
const initialModalJson = ref('');

const collapsedMap = ref<Record<string, boolean>>({});

function extractLensNames(arts: Array<ArtifactSpec>): Array<string> {
  const names = new Set<string>(['Default']);
  for (const a of arts) {
    for (const l of a.lenses) {
      if (l.name.trim()) names.add(l.name.trim());
    }
  }
  return Array.from(names);
}

const sceneLenses = ref<Array<string>>(extractLensNames(artifacts.value));

function handleSidebarResize(clientX: number): void {
  const minW = 360;
  const maxW = Math.max(480, window.innerWidth - 320);
  sidebarWidth.value = Math.min(maxW, Math.max(minW, clientX));
}

const visualGuides = computed(() => {
  const items: Array<import('./core/analyzer/level').VisualGuideItem> = [];
  activeLevel.value.conditions.forEach((cond, idx) => {
    if ('visual' in cond && cond.visual) {
      items.push({
        visual: cond.visual,
        met: Boolean(sim.conditionProgress.value[idx]?.met),
      });
    }
  });
  return items;
});

const allCollapsed = computed(
  () =>
    artifacts.value.length > 0 &&
    artifacts.value.every((a) => collapsedMap.value[a.id] === true)
);

const availableTemplateIds = computed(() => {
  return artifacts.value.map((a) => a.id);
});

const levelLocks = computed(() => activeLevel.value.locks);

const canAddArtifacts = computed(() => {
  if (sim.isLocked.value) return false;
  if (levelLocks.value?.canAddArtifacts === false) return false;
  if (
    levelLocks.value?.maxArtifacts !== undefined &&
    artifacts.value.length >= levelLocks.value.maxArtifacts
  ) {
    return false;
  }
  return true;
});

function getArtifactLockRule(artifactId: string) {
  return levelLocks.value?.artifacts?.find((r) => r.artifactId === artifactId);
}

function loadGuide(guideId: string): void {
  sim.pause();
  const found = GUIDE_LEVELS.find((g) => g.level.id === guideId) ?? GUIDE_LEVELS[0];
  selectedGuideId.value = found.level.id;
  activeLevel.value = found.level;
  guideDescription.value = found.description;
  guideHints.value = [...found.hints];
  collapsedMap.value = {};
  macros.value = JSON.parse(JSON.stringify(found.macros));
  blueprints.value = JSON.parse(JSON.stringify(found.blueprints));
  artifacts.value = JSON.parse(JSON.stringify(found.artifacts));
  sceneLenses.value = extractLensNames(artifacts.value);
  syncAllArtifactsLenses();
  sim.setLens('Default');
  sim.reset();
}

function handleSwitchMode(nextMode: 'guide' | 'architect'): void {
  mode.value = nextMode;
  if (nextMode === 'guide') {
    loadGuide(selectedGuideId.value);
  } else {
    activeLevel.value = createArchitectSpec();
    guideDescription.value =
      'Free sandbox: configure space, precision profile, and build your own universe.';
    guideHints.value = [];
    sim.reset();
  }
}

function handleUpdateArchitect(patch: {
  dimension?: Dimension;
  profile?: ProfileId;
  allowCutoff?: boolean;
}): void {
  if (sim.isLocked.value) return;
  activeLevel.value = { ...activeLevel.value, ...patch };
  sim.init();
}

function addArtifact(): void {
  let idx = artifacts.value.length + 1;
  let candidate = 'Artifact_' + idx;
  while (artifacts.value.some((a) => a.id === candidate)) {
    idx++;
    candidate = 'Artifact_' + idx;
  }

  artifacts.value.push({
    id: candidate,
    items: [],
    fields: [],
    positionBindings: {},
    lenses: sceneLenses.value.map((name) => ({ name, r: '0', g: '0', b: '0' })),
  });
}

function removeArtifact(idx: number): void {
  artifacts.value.splice(idx, 1);
}

async function clearScene(): Promise<void> {
  if (sim.isLocked.value) return;
  const ok = await ask({
    title: 'Clear Scene',
    message: 'Remove all artifacts, blocks, and macros from the current workspace?',
    confirmText: 'Clear All',
  });
  if (ok) {
    artifacts.value = [];
    blueprints.value = [];
    macros.value = [];
    sceneLenses.value = ['Default'];
    sim.setLens('Default');
    sim.reset();
  }
}

function handleExportScene(): void {
  const bundle = library.buildSceneBundle({
    title: activeLevel.value.title,
    dimension: activeLevel.value.dimension,
    profile: activeLevel.value.profile,
    allowCutoff: activeLevel.value.allowCutoff,
    lenses: sceneLenses.value,
    macros: macros.value,
    blueprints: blueprints.value,
    artifacts: artifacts.value,
  });

  const safeName = activeLevel.value.title
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const filename = `${safeName || 'axioma_scene'}.axioma.json`;

  const blob = new Blob([JSON.stringify(bundle, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

async function handleImportScene(file: File): Promise<void> {
  if (sim.isLocked.value) return;
  try {
    const text = await file.text();
    const bundle = library.parseSceneBundle(text);

    if (
      artifacts.value.length > 0 ||
      blueprints.value.length > 0 ||
      macros.value.length > 0
    ) {
      const ok = await ask({
        title: 'Import Scene',
        message: `Replace current workspace with "${bundle.meta.title}" (${bundle.artifacts.length} artifacts)?`,
        confirmText: 'Load Scene',
      });
      if (!ok) return;
    }

    sim.pause();
    mode.value = 'architect';
    activeLevel.value = {
      id: 'imported_scene',
      title: bundle.meta.title,
      dimension: bundle.meta.dimension,
      profile: bundle.meta.profile,
      allowCutoff: bundle.meta.allowCutoff,
      maxTicks: 10000,
      conditions: [],
    };
    guideDescription.value = `Imported scene: ${bundle.meta.title}`;
    guideHints.value = [];
    collapsedMap.value = {};

    sceneLenses.value = bundle.lenses;
    macros.value = bundle.macros;
    blueprints.value = bundle.blueprints;
    artifacts.value = bundle.artifacts;
    syncAllArtifactsLenses();

    sim.setLens('Default');
    sim.reset();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await ask({
      title: 'Scene Import Error',
      message: msg,
      confirmText: 'OK',
    });
  }
}

function handleSaveArtifact(art: ArtifactSpec): void {
  const bundle = library.buildSelfContainedArtifactBundle(
    art,
    blueprints.value,
    macros.value
  );
  library.saveArtifactTemplate(bundle.artifact);
  bundle.blueprints.forEach((bp) => library.saveBlueprintTemplate(bp));
  bundle.macros.forEach((m) => library.saveMacroTemplate(m));
}

function handleExportJson(item: unknown): void {
  initialModalJson.value = library.exportToJson(item);
  navigator.clipboard?.writeText(initialModalJson.value).catch(() => {});
  showLibrary.value = true;
}

function handleExportArtifact(art: ArtifactSpec): void {
  const bundle = library.buildSelfContainedArtifactBundle(
    art,
    blueprints.value,
    macros.value
  );
  handleExportJson(bundle);
}

function handleSpawnFromLibrary(template: ArtifactSpec): void {
  const clone: ArtifactSpec = JSON.parse(JSON.stringify(template));

  // Ensure unique ID on scene
  let candidateId = clone.id;
  let counter = 2;
  while (artifacts.value.some((a) => a.id === candidateId)) {
    candidateId = clone.id + '_' + counter++;
  }
  clone.id = candidateId;

  // Restore dependent blueprints if missing from current scene
  for (const item of clone.items) {
    if (item.kind !== 'block') continue;
    if (!blueprints.value.some((b) => b.id === item.blueprintId)) {
      const savedBp = library.savedBlueprints.value.find((b) => b.id === item.blueprintId);
      if (savedBp) {
        blueprints.value.push(JSON.parse(JSON.stringify(savedBp)));
      }
    }
  }

  // Restore dependent macros if missing from current scene
  const textBlob = JSON.stringify({ clone, bps: blueprints.value });
  for (const savedMacro of library.savedMacros.value) {
    if (macros.value.some((m) => m.name === savedMacro.name)) continue;
    if (new RegExp(`\\b${savedMacro.name}\\s*\\(`).test(textBlob)) {
      macros.value.push(JSON.parse(JSON.stringify(savedMacro)));
    }
  }

  // Register any new lenses brought by this artifact into global sceneLenses
  for (const lens of clone.lenses) {
    const trimmed = lens.name.trim();
    if (trimmed && !sceneLenses.value.includes(trimmed)) {
      sceneLenses.value.push(trimmed);
    }
  }

  artifacts.value.push(clone);
  syncAllArtifactsLenses();
  showLibrary.value = false;
}

function handleAddBlueprintFromLibrary(template: BlockBlueprint): void {
  const clone: BlockBlueprint = JSON.parse(JSON.stringify(template));
  if (!blueprints.value.some((b) => b.id === clone.id)) {
    blueprints.value.push(clone);
  }
  showLibrary.value = false;
}

function handleImportRawJson(raw: string): void {
  const res = library.importFromJson(raw);
  if (res.blueprints) {
    for (const bp of res.blueprints) {
      if (!blueprints.value.some((b) => b.id === bp.id)) {
        blueprints.value.push(JSON.parse(JSON.stringify(bp)));
      }
    }
  }
  if (res.macros) {
    for (const m of res.macros) {
      if (!macros.value.some((existing) => existing.name === m.name)) {
        macros.value.push(JSON.parse(JSON.stringify(m)));
      }
    }
  }
}

function handleAddGlobalLens(name: string): void {
  if (sceneLenses.value.includes(name)) return;
  sceneLenses.value.push(name);
  for (const art of artifacts.value) {
    art.lenses.push({ name, r: '0', g: '0', b: '0' });
  }
}

function handleRenameGlobalLens(oldName: string, newName: string): void {
  const idx = sceneLenses.value.indexOf(oldName);
  if (idx !== -1) sceneLenses.value[idx] = newName;
  for (const art of artifacts.value) {
    const lens = art.lenses.find((l) => l.name === oldName);
    if (lens) lens.name = newName;
  }
  if (sim.activeLens.value === oldName) {
    sim.setLens(newName);
  }
}

function handleRemoveGlobalLens(name: string): void {
  sceneLenses.value = sceneLenses.value.filter((n) => n !== name);
  for (const art of artifacts.value) {
    art.lenses = art.lenses.filter((l) => l.name !== name);
  }
  if (sim.activeLens.value === name) {
    sim.setLens('Default');
  }
}

function syncAllArtifactsLenses(): void {
  for (const art of artifacts.value) {
    for (const lensName of sceneLenses.value) {
      if (!art.lenses.some((l) => l.name === lensName)) {
        art.lenses.push({ name: lensName, r: '0', g: '0', b: '0' });
      }
    }
  }
}

function toggleArtifactCollapse(id: string): void {
  collapsedMap.value[id] = !collapsedMap.value[id];
}

function toggleCollapseAll(): void {
  const nextState = !allCollapsed.value;
  const nextMap: Record<string, boolean> = {};
  for (const art of artifacts.value) {
    nextMap[art.id] = nextState;
  }
  collapsedMap.value = nextMap;
}

function prepareCleanTutorialWorkspace(): void {
  sim.pause();

  isSidebarCollapsed.value = false;
  mode.value = "guide";
  activeLevel.value = ONBOARDING_LEVEL;
  guideDescription.value = 'Interactive tutorial workspace. Build from empty vacuum.';
  guideHints.value = [];
  collapsedMap.value = {};
  artifacts.value = [];
  blueprints.value = [];
  macros.value = [];
  sceneLenses.value = ['Default'];

  sim.setLens('Default');
  sim.reset();
}

function handleStartTutorial(): void {
  prepareCleanTutorialWorkspace();
  onboarding.startTour();
}

watch(
  [artifacts, macros, blueprints],
  () => {
    if (!sim.isLocked.value) {
      sim.init(true);
    }
  },
  { deep: true }
);

watch(
  blueprints,
  (nextBps) => {
    const validIds = new Set(nextBps.map((b) => b.id));
    for (const art of artifacts.value) {
      art.items = art.items.filter(
        (item) => item.kind !== 'block' || validIds.has(item.blueprintId)
      );
    }
  },
  { deep: true }
);

onMounted(() => {
  if (onboarding.checkFirstVisit()) {
    prepareCleanTutorialWorkspace();
  } else {
    syncAllArtifactsLenses();
    sim.init();
  }
});
onUnmounted(() => sim.pause());
</script>

<template>
  <div class="layout">
    <aside
      v-show="!isSidebarCollapsed"
      class="editor-pane"
      :style="{ width: sidebarWidth + 'px' }"
    >
      <div class="sidebar-static">
        <header class="header">
          <h1>AXIOMA</h1>
          <div class="header-right">
            <button class="btn tiny" @click="handleStartTutorial">
              ? Tutorial
            </button>
            <span class="badge">{{ activeLevel.profile }}</span>
          </div>
        </header>

        <ModeSelector
          :mode="mode"
          :guides="GUIDE_LEVELS"
          :selected-guide-id="selectedGuideId"
          :active-spec="activeLevel"
          :description="guideDescription"
          :hints="guideHints"
          :locked="sim.isLocked.value"
          @switch-mode="handleSwitchMode"
          @select-guide="loadGuide"
          @update-architect="handleUpdateArchitect"
          @export-scene="handleExportScene"
          @import-scene="handleImportScene"
        />

        <div class="editor-toolbar">
          <span class="toolbar-title">Constructor</span>
          <div class="header-right">
            <button class="btn tiny" @click="initialModalJson = ''; showLibrary = true">
              Library ({{ library.savedArtifacts.value.length + library.savedBlueprints.value.length }})
            </button>
            <span class="version-tag">v0.1</span>
          </div>
        </div>

        <div v-if="sim.compileError.value" class="error-box">{{ sim.compileError.value }}</div>

        <div v-if="sim.isLocked.value" class="lock-banner">
          🔒 Laws sealed during experiment. Reset to t=0 to edit.
        </div>
      </div>

      <div class="sidebar-scroll">
        <MacroEditor
          :macros="macros"
          :locked="sim.isLocked.value"
          :can-add="levelLocks?.canAddMacros !== false"
          :locked-names="levelLocks?.lockedMacroNames"
        />

        <BlockLibraryEditor
          :blueprints="blueprints"
          :macros="macros"
          :locked="sim.isLocked.value"
          :can-add="levelLocks?.canAddBlueprints !== false"
          :locked-ids="levelLocks?.lockedBlueprintIds"
          @save-blueprint="library.saveBlueprintTemplate"
          @export-blueprint="handleExportJson"
        />

        <LensManager
          :lens-names="sceneLenses"
          :locked="sim.isLocked.value"
          @add-lens="handleAddGlobalLens"
          @rename-lens="handleRenameGlobalLens"
          @remove-lens="handleRemoveGlobalLens"
        />


        <div class="artifacts-header">
          <span class="section-title">Artifacts ({{ artifacts.length }})</span>
          <button
            class="btn tiny"
            :disabled="artifacts.length === 0"
            @click="toggleCollapseAll"
          >
            {{ allCollapsed ? 'Expand All' : 'Collapse All' }}
          </button>
          <div class="header-right">
            <button class="btn tiny primary" :disabled="!canAddArtifacts" data-tour="add-artifact-btn" @click="addArtifact">
              + Artifact
            </button>
            <button
              class="btn tiny danger"
              :disabled="
                sim.isLocked.value ||
                Boolean(levelLocks) ||
                (artifacts.length === 0 && blueprints.length === 0 && macros.length === 0)
              "
              @click="clearScene"
            >
              Clear Scene
            </button>
          </div>
        </div>

        <div class="artifacts-list">
          <ArtifactCard
            v-for="(art, idx) in artifacts"
            :key="`${activeLevel.id}_${idx}`"
            :artifact="art"
            :all-artifact-ids="artifacts.map((a) => a.id)"
            :blueprints="blueprints"
            :macros="macros"
            :dimension="activeLevel.dimension"
            :allow-cutoff="activeLevel.allowCutoff"
            :locked="sim.isLocked.value"
            :lock-rule="getArtifactLockRule(art.id)"
            :can-remove="levelLocks?.canRemoveArtifacts !== false"
            :collapsed="Boolean(collapsedMap[art.id])"
            :available-template-ids="availableTemplateIds"
            @remove="removeArtifact(idx)"
            @save-template="handleSaveArtifact(art)"
            @export-json="handleExportArtifact(art)"
            @toggle-collapse="toggleArtifactCollapse(art.id)"
          />
        </div>
      </div>
    </aside>

    <SplitResizer
      :collapsed="isSidebarCollapsed"
      @resize="handleSidebarResize"
      @toggle-collapse="isSidebarCollapsed = !isSidebarCollapsed"
    />

    <ViewportCanvas
      :backend="sim.backend.value"
      :wasm-available="sim.wasmAvailable.value"
      :points="sim.renderPoints.value"
      :guides="visualGuides"
      :conditions="sim.conditionProgress.value"
      :dimension="activeLevel.dimension"
      :tick="sim.tick.value"
      :max-ticks="activeLevel.maxTicks"
      :total-energy="sim.totalEnergy.value"
      :status="sim.status.value"
      :is-running="sim.isRunning.value"
      :active-lens="sim.activeLens.value"
      :lenses="sceneLenses"
      :initial-zoom="activeLevel.initialZoom"
      @start="sim.start"
      @pause="sim.pause"
      @step="sim.stepOnce"
      @reset="sim.reset"
      @select-lens="sim.setLens"
      @open-stats="showStatisticModal = true"
      @select-backend="sim.setBackend"
    />

    <LibraryModal
      v-if="showLibrary"
      :saved-artifacts="library.savedArtifacts.value"
      :saved-blueprints="library.savedBlueprints.value"
      :initial-json="initialModalJson"
      :locked="sim.isLocked.value"
      @close="showLibrary = false"
      @spawn-artifact="handleSpawnFromLibrary"
      @spawn-blueprint="handleAddBlueprintFromLibrary"
      @delete-artifact="library.removeArtifactTemplate"
      @delete-blueprint="library.removeBlueprintTemplate"
      @import-raw-json="handleImportRawJson"
    />

    <OnboardingOverlay
      :context="{
        artifactCount: artifacts.length,
        itemCount: artifacts[0]?.items.length ?? 0,
        blockInstanceCount: artifacts.reduce(
          (sum, a) => sum + a.items.filter((i) => i.kind === 'block').length,
          0
        ),
        macroCount: macros.length,
        blueprintCount: blueprints.length,
        tick: sim.tick.value,
        isRunning: sim.isRunning.value,
      }"
      @tour-ended="loadGuide(GUIDE_LEVELS[0].level.id)"
    />

    <ConfirmDialog />
    <FormulaExpandModal />

    <StatisticModal
      :is-open="showStatisticModal"
      :records="sim.tickRecords.value"
      @close="showStatisticModal = false"
      @clear="sim.clearRecords"
    />
  </div>
</template>

<style scoped>
.layout {
  display: flex;
  height: 100vh;
  width: 100vw;
  overflow: hidden;
}

.editor-pane {
  background: #0f131c;
  display: flex;
  flex-direction: column;
  height: 100vh;
  flex-shrink: 0;
}

.sidebar-static {
  padding: 14px 16px 10px;
  border-bottom: 1px solid #1e293b;
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex-shrink: 0;
  background: #0c1018;
}

.sidebar-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 12px 16px 24px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.sidebar-scroll > * {
  flex-shrink: 0;
}

.header,
.editor-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.header h1 {
  font-size: 18px;
  letter-spacing: 2px;
  color: #38bdf8;
}

.toolbar-title {
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.8px;
  color: #cbd5e1;
  font-weight: bold;
}

.badge,
.version-tag {
  font-size: 11px;
  padding: 2px 8px;
  background: #1e293b;
  border-radius: 4px;
  color: #94a3b8;
}

.artifacts-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 4px;
}

.section-title {
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: #94a3b8;
  font-weight: bold;
}

.error-box {
  background: rgba(220, 38, 38, 0.2);
  border: 1px solid #ef4444;
  color: #fca5a5;
  padding: 8px;
  border-radius: 4px;
  font-size: 12px;
}

.lock-banner {
  background: rgba(245, 158, 11, 0.15);
  border: 1px solid #d97706;
  color: #fcd34d;
  padding: 6px 8px;
  border-radius: 4px;
  font-size: 12px;
}

.danger {
  color: #f87171;
  border-color: #7f1d1d;
}
</style>
