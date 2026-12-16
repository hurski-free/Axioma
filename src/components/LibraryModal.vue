<script setup lang="ts">
import { ref } from 'vue';

import { useConfirm } from '../composables/useConfirm';

import type { ArtifactSpec, BlockBlueprint } from '../core/types';

const props = defineProps<{
  savedArtifacts: ArtifactSpec[];
  savedBlueprints: BlockBlueprint[];
  initialJson?: string;
  locked: boolean;
}>();

const emit = defineEmits<{
  close: [];
  spawnArtifact: [art: ArtifactSpec];
  spawnBlueprint: [bp: BlockBlueprint];
  deleteArtifact: [idx: number];
  deleteBlueprint: [idx: number];
  importRawJson: [raw: string];
  exportItem: [item: unknown, label: string];
}>();


const jsonBuffer = ref(props.initialJson ?? '');
const statusMsg = ref<string | null>(null);
const isError = ref(false);

const { ask } = useConfirm();

async function confirmDeleteArtifact(idx: number, id: string): Promise<void> {
  const ok = await ask({
    title: 'Delete from Library',
    message: `Permanently delete saved artifact "${id}" from your library?`,
  });
  if (ok) {
    emit('deleteArtifact', idx);
  }
}

async function confirmDeleteBlueprint(idx: number, name: string): Promise<void> {
  const ok = await ask({
    title: 'Delete from Library',
    message: `Permanently delete saved blueprint "${name}" from your library?`,
  });
  if (ok) {
    emit('deleteBlueprint', idx);
  }
}

function showMessage(msg: string, error = false): void {
  statusMsg.value = msg;
  isError.value = error;
}

function handleCopy(item: unknown, label: string): void {
  jsonBuffer.value = JSON.stringify(item, null, 2);
  navigator.clipboard?.writeText(jsonBuffer.value);
  showMessage(`Exported "${label}" to text area & clipboard`);
  emit('exportItem', item, label);
}

function handleImport(): void {
  try {
    emit('importRawJson', jsonBuffer.value);
    showMessage('Successfully imported into Library!');
  } catch (err) {
    showMessage(err instanceof Error ? err.message : String(err), true);
  }
}

function handleExportAll(): void {
  handleCopy(
    {
      version: 1,
      artifacts: props.savedArtifacts,
      blueprints: props.savedBlueprints,
    },
    'Full Library Bundle'
  );
}
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('close')">
    <div class="modal-card">
      <header class="modal-header">
        <h2>Artifact & Block Library</h2>
        <div class="header-btns">
          <button class="btn tiny" @click="handleExportAll">Export All JSON</button>
          <button class="btn tiny danger" @click="emit('close')">✕</button>
        </div>
      </header>

      <!-- Saved Artifacts -->
      <div class="section">
        <div class="section-title">Saved Artifacts ({{ savedArtifacts.length }})</div>
        <div v-if="savedArtifacts.length === 0" class="hint">
          No saved artifacts yet. Click "Save" on any artifact card in the editor.
        </div>
        <div v-for="(art, idx) in savedArtifacts" :key="idx" class="lib-row">
          <div class="lib-info">
            <strong>{{ art.id }}</strong>
            <span class="meta">({{ art.items.length }} params, {{ art.fields.length }} fields)</span>
          </div>
          <div class="lib-actions">
            <button
              class="btn tiny primary"
              :disabled="locked"
              title="Add instance to current scene"
              @click="emit('spawnArtifact', art)"
            >
              + To Scene
            </button>
            <button class="btn tiny" @click="handleCopy(art, art.id)">JSON</button>
            <button class="btn tiny danger" @click="confirmDeleteArtifact(idx, art.id)">×</button>
          </div>
        </div>
      </div>

      <!-- Saved Blueprints -->
      <div v-if="savedBlueprints.length > 0" class="section">
        <div class="section-title">Saved Block Blueprints ({{ savedBlueprints.length }})</div>
          <div v-for="(bp, idx) in savedBlueprints" :key="idx" class="lib-row">
            <div class="lib-info">
              <strong>{{ bp.name }}</strong>
              <span class="meta">params: [{{ bp.params.map((p) => p.name).join(', ') }}]</span>
            </div>
            <div class="lib-actions">
              <button
                class="btn tiny primary"
                :disabled="locked"
                title="Add blueprint to current scene"
                @click="emit('spawnBlueprint', bp)"
              >
                + To Scene
              </button>
              <button class="btn tiny" @click="handleCopy(bp, bp.name)">JSON</button>
              <button class="btn tiny danger" @click="confirmDeleteBlueprint(idx, bp.name)">×</button>
            </div>
          </div>
      </div>

      <!-- JSON Import / Export Box -->
      <div class="section">
        <div class="section-header">
          <span class="section-title">JSON Exchange (Paste or Copy)</span>
          <button class="btn tiny primary" :disabled="!jsonBuffer.trim()" @click="handleImport">
            Import JSON
          </button>
        </div>
        <textarea
          v-model="jsonBuffer"
          class="json-area"
          rows="7"
          placeholder="Paste Artifact, BlockBlueprint, or LibraryBundle JSON here..."
        ></textarea>
        <div v-if="statusMsg" class="status-msg" :class="{ err: isError }">{{ statusMsg }}</div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(5, 7, 12, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 50;
}

.modal-card {
  width: 560px;
  max-width: 92vw;
  max-height: 85vh;
  background: #0f131c;
  border: 1px solid #334155;
  border-radius: 8px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  overflow-y: auto;
}

.modal-header,
.section-header,
.lib-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.modal-header h2 {
  font-size: 15px;
  color: #38bdf8;
}

.header-btns,
.lib-actions {
  display: flex;
  gap: 6px;
}

.section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.section-title {
  font-size: 11px;
  text-transform: uppercase;
  color: #94a3b8;
  font-weight: bold;
}

.hint {
  font-size: 11px;
  color: #475569;
}

.lib-row {
  background: #131824;
  border: 1px solid #1e293b;
  padding: 6px 10px;
  border-radius: 4px;
  font-size: 12px;
}

.lib-info {
  display: flex;
  align-items: center;
  gap: 8px;
}

.meta {
  font-size: 11px;
  color: #64748b;
}

.json-area {
  width: 100%;
  background: #090b10;
  border: 1px solid #334155;
  color: #34d399;
  padding: 8px;
  border-radius: 4px;
  font-family: inherit;
  font-size: 11px;
  resize: vertical;
}

.status-msg {
  font-size: 11px;
  color: #34d399;
}

.status-msg.err {
  color: #f87171;
}

.danger {
  color: #f87171;
  border-color: #7f1d1d;
}
</style>
