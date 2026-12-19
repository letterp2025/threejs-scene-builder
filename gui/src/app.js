import { $, items } from './ui.js';
import { catalog } from './catalog.js';
import { inspector } from './inspector.js';
import { timeline } from './timeline.js';
import { graphView, initGraph } from './graph.js';
import { initPreview } from './preview.js';
import { initNavigation, showTab } from './navigation.js';
import { project } from './project.js';
import { initPlayback } from './playback.js';

const { invoke } = window.__TAURI__.core;
const cli = (...args) => invoke('scene', { args });
const state = { entries: [], frame: 0, selected: null };
let busy = false;
const playback = initPlayback(state, cli, invoke);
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
  if (nextMode === 'graph') playback.pause();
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

initNavigation();
initGraph(() => toggleFocusMode('graph'));
initPreview(() => toggleFocusMode('preview'));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && focusMode && !$('commands').matches(':popover-open')) {
    event.preventDefault();
    setFocusMode(null);
  }
});

async function task(action) {
  if (busy) return;
  busy = true;
  playback.pause();
  document.body.setAttribute('aria-busy', 'true');
  $('status').title = '';
  $('status').textContent = 'Working…';
  try {
    $('status').textContent = await action() || 'Ready';
  } catch (error) {
    $('status').textContent = String(error);
    $('status').title = String(error);
  } finally {
    busy = false;
    document.body.removeAttribute('aria-busy');
  }
}

function redraw(op) {
  const g = state.graph;
  const { width, height, frames } = g.settings;
  state.frame = Math.min(state.frame, frames - 1);
  $('filename').textContent = state.file.split(/[\\/]/).pop();
  $('filename').title = state.file;
  $('resolution').textContent = width + ' × ' + height;
  $('reload').disabled = false;
  catalog(state, change);
  graphView(state, select);
  if (op !== 'settings') inspector(state, change);
  if (op === 'settings' || op === 'read') project(state, change);
  timeline(state, select);
}

function select(id) {
  if (state.selected !== id) {
    state.selected = id;
    catalog(state, change);
    graphView(state, select);
    inspector(state, change);
    timeline(state, select);
  }
  showTab('inspector');
}

function refresh(op = 'read') {
  redraw(op);
  return playback.load();
}

function change([op, ...args], selected) {
  task(async () => {
    const result = await cli(op, state.file, ...args);
    state.graph = result.graph;
    state.selected = items(state).some(n => n.id === selected) ? selected : null;
    if (['add', 'animate', 'remove'].includes(op)) showTab(state.selected ? 'inspector' : 'library');
    return refresh(op);
  });
}

function load(create, grain = false) {
  task(async () => {
    const file = await invoke('choose', { create });
    if (!file) return;
    let result = await cli(create ? 'new' : 'read', file);
    if (grain) result = await cli('add',file,'background','ELM-noise-grain');
    if (focusMode) setFocusMode(null);
    Object.assign(state, result, { frame: 0 });
    state.selected = items(state)[0]?.id;
    showTab(state.selected ? 'inspector' : 'library');
    return refresh();
  });
}

$('create').onclick = () => load(true);
$('starter').onclick = () => load(true, true);
$('open').onclick = () => load(false);
$('reload').onclick = () => change(['read'], state.selected);
$('search').oninput = () => catalog(state, change);
$('save').onclick = () => task(playback.download);
task(async () => {
  const { entries } = await cli('list');
  state.entries = entries;
  state.defs = new Map(entries.map(d => [d.id,d]));
  catalog(state, change);
  const file = await invoke('initial_graph');
  if (file) {
    Object.assign(state, await cli('read',file));
    state.selected = items(state)[0]?.id;
    showTab(state.selected ? 'inspector' : 'library');
    return refresh();
  }
  return 'Open a scene or create a new graph.';
});
