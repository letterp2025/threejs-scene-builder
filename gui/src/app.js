import { $, items } from './ui.js';
import { catalog } from './catalog.js';
import { inspector } from './inspector.js';
import { timeline } from './timeline.js';
import { graphView, initGraph } from './graph.js';
import { hidePreview, initPreview, showPreview } from './preview.js';

const { invoke } = window.__TAURI__.core;
const cli = (...args) => invoke('scene', { args });
const state = { entries: [], frame: 0, selected: null };
let busy = false;
let generation = 0;
let pending = null;
let rendering = false;
let focusMode = null;
let focusOrigin = null;

function syncFocusButton(id, active, panelName) {
  const control = $(id);
  control.textContent = active ? 'Restore' : 'Focus';
  control.setAttribute('aria-label', active ? `Restore ${panelName} layout` : `Focus ${panelName}`);
  control.setAttribute('aria-pressed', String(active));
  control.title = active ? `Restore ${panelName} and other panels` : `Expand ${panelName}`;
}

function setFocusMode(nextMode) {
  if (nextMode === focusMode) nextMode = null;
  if (nextMode) focusOrigin = nextMode;
  focusMode = nextMode;
  document.body.classList.toggle('graph-focus', focusMode === 'graph');
  document.body.classList.toggle('preview-focus', focusMode === 'preview');
  syncFocusButton('graphFocus', focusMode === 'graph', 'scene graph');
  syncFocusButton('previewFocus', focusMode === 'preview', 'preview');
  if (!focusMode && focusOrigin) {
    const originId = focusOrigin === 'graph' ? 'graphFocus' : 'previewFocus';
    focusOrigin = null;
    requestAnimationFrame(() => $(originId).focus({ preventScroll: true }));
  }
}

function toggleFocusMode(panel) {
  setFocusMode(focusMode === panel ? null : panel);
}

initGraph(() => toggleFocusMode('graph'));
initPreview(() => toggleFocusMode('preview'));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && focusMode) {
    event.preventDefault();
    setFocusMode(null);
  }
});

async function task(action) {
  if (busy) return;
  busy = true;
  document.body.setAttribute('aria-busy', 'true');
  $('status').textContent = 'Working…';
  try {
    $('status').textContent = await action() || 'Ready';
  } catch (error) {
    $('status').textContent = String(error);
    if (state.graph) redraw();
  } finally {
    busy = false;
    document.body.removeAttribute('aria-busy');
  }
}

function redraw() {
  const g = state.graph;
  const { width, height, frames } = g.settings;
  state.frame = Math.min(state.frame, frames - 1);
  $('filename').textContent = state.file.split(/[\\/]/).pop();
  $('filename').title = state.file;
  $('resolution').textContent = width + ' × ' + height;
  $('reload').disabled = false;
  catalog(state, change);
  graphView(state, select);
  inspector(state, change, select);
  timeline(state, seek, select);
}

function select(id) {
  state.selected = id;
  redraw();
}

// Coalesce edits while an older snapshot is in flight. Only the latest can be exported.
async function drain() {
  if (rendering) return;
  rendering = true;
  try {
    while (pending) {
      const { file, frame, ticket } = pending;
      pending = null;
      try {
        const { png } = await cli('snapshot', file, String(frame));
        if (ticket !== generation) continue;
        showPreview('data:image/png;base64,' + png);
        $('save').disabled = false;
        $('status').textContent = 'Frame ' + frame + '   /   ' + file;
      } catch (error) {
        if (ticket === generation) $('status').textContent = String(error);
      }
    }
  } finally {
    rendering = false;
  }
}

function refresh() {
  generation++;
  pending = null;
  $('save').disabled = true;
  if (!state.graph.output || $('preview').dataset.file !== state.file) {
    hidePreview($('preview').dataset.file !== state.file);
  }
  $('preview').dataset.file = state.file;
  redraw();
  if (!state.graph.output) return 'Choose a layer as output to render the scene.';
  pending = { file: state.file, frame: state.frame, ticket: generation };
  drain();
  return 'Rendering frame ' + state.frame + '…';
}

function seek(frame) {
  task(() => {
    state.frame = frame;
    return refresh();
  });
}

function change([op, ...args], selected) {
  task(async () => {
    const result = await cli(op, state.file, ...args);
    state.graph = result.graph;
    state.selected = selected;
    return refresh();
  });
}

function load(create, grain = false) {
  task(async () => {
    const file = await invoke('choose', { create });
    if (!file) return;
    let result = await cli(create ? 'new' : 'read', file);
    if (grain) result = await cli('add',file,'background','ELM-noise-grain');
    Object.assign(state, result, { frame: 0 });
    state.selected = items(state)[0]?.id;
    return refresh();
  });
}

$('create').onclick = () => load(true);
$('starter').onclick = () => load(true, true);
$('open').onclick = () => load(false);
$('reload').onclick = () => change(['read'], state.selected);
$('search').oninput = () => catalog(state, change);
$('save').onclick = () => {
  const a = document.createElement('a');
  a.download = 'frame-' + state.frame + '.png';
  a.href = $('preview').src;
  a.click();
};
task(async () => {
  const { entries } = await cli('list');
  state.entries = entries;
  state.defs = new Map(entries.map(d => [d.id,d]));
  catalog(state, change);
  const file = await invoke('initial_graph');
  if (file) {
    Object.assign(state, await cli('read',file));
    state.selected = items(state)[0]?.id;
    return refresh();
  }
  return 'Open a scene or create a new graph.';
});
