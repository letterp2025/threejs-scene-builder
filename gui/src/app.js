import { $, items } from './ui.js';
import { catalog } from './catalog.js';
import { inspector } from './inspector.js';
import { timeline } from './timeline.js';
import { graphView, initGraph } from './graph.js';
import { initPreview } from './preview.js';
import { initNavigation, showTab } from './navigation.js';
import { project } from './project.js';
import { session } from './session.js';

const { invoke } = window.__TAURI__.core;
const cli = (...args) => invoke('scene', { args });
const state = { entries: [], frame: 0, selected: null, revision: 0, openCompositionId: null };
const editor = session(state, invoke, cli, { select, change, scope, exitFocus: () => {
  if (focusMode) setFocusMode(null);
} });
const { task } = editor;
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
  editor.focus(focusMode === 'graph' ? 'network' : focusMode ? 'viewer' : null);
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
initGraph(() => toggleFocusMode('graph'), scope);
function scope(id) {
  state.openCompositionId = id;
  catalog(state, change);
  graphView(state, select, change);
  timeline(state, select, change);
  editor.scope(id);
}
initPreview(() => toggleFocusMode('preview'));
document.addEventListener('keydown', (event) => {
  if (!event.defaultPrevented && event.key === 'Escape' && focusMode && !document.querySelector(':popover-open,dialog[open]')) {
    event.preventDefault();
    setFocusMode(null);
  }
});

function redraw(op) {
  const g = state.graph;
  const { width, height, frames } = g.settings;
  state.frame = Math.min(state.frame, frames - 1);
  $('filename').textContent = state.file.split(/[\\/]/).pop();
  $('filename').title = state.file;
  $('resolution').textContent = width + ' × ' + height;
  $('reload').disabled = false;
  $('movie').disabled = !g.output;
  catalog(state, change);
  graphView(state, select, change);
  if (op !== 'settings') inspector(state, change);
  if (op === 'settings' || op === 'read') project(state, change);
  timeline(state, select, change);
}

function select(id) {
  if (state.selected !== id) {
    state.selected = id;
    catalog(state, change);
    graphView(state, select, change);
    inspector(state, change);
    timeline(state, select, change);
  }
  showTab('inspector');
  editor.select(id);
}

async function refresh(op = 'read', tab) {
  state.suggestions = [];
  state.suggestionError = '';
  redraw(op);
  try {
    state.suggestions = (await cli('suggest', state.file)).suggestions;
  } catch (error) {
    state.suggestionError = String(error);
  }
  catalog(state, change);
  return editor.refresh(op, tab);
}

function change([op, ...args], selected) {
  task(async () => {
    const result = await cli(op, state.file, ...args);
    state.graph = result.graph;
    if (op === 'add' && args[1] === 'NODE-composition') state.openCompositionId = args[0];
    if (!state.graph.compositions.some(group => group.id === state.openCompositionId)) state.openCompositionId = null;
    state.selected = items(state).some(n => n.id === selected) ? selected : null;
    const tab = ['add', 'animate', 'remove'].includes(op) ? (state.selected ? 'inspector' : 'library') : null;
    if (tab) showTab(tab);
    return refresh(op, tab);
  });
}

function load(create, grain = false) {
  task(async () => {
    const file = await invoke('choose', { create });
    if (!file) return;
    let result = await cli(create ? 'new' : 'read', file);
    if (grain) result = await cli('add',file,'background','ELM-noise-grain');
    if (focusMode) setFocusMode(null);
    Object.assign(state, result, { frame: 0, openCompositionId: null });
    state.selected = firstVisibleNode();
    showTab(state.selected ? 'inspector' : 'library');
    return refresh('read', state.selected ? 'inspector' : 'library');
  });
}

$('create').onclick = () => load(true);
$('starter').onclick = () => load(true, true);
$('open').onclick = () => load(false);
$('reload').onclick = () => change(['read'], state.selected);
$('search').oninput = () => catalog(state, change);
$('save').onclick = () => task(editor.download);
$('movie').onclick = () => task(async () => {
  const path = await invoke('choose_movie_export', { graphFile: state.file });
  if (!path) return;
  $('status').textContent = 'Exporting silent MP4…';
  const result = await cli('export', state.file, '0', String(state.graph.settings.frames - 1), path);
  return 'Exported silent MP4 to ' + result.output;
});
task(async () => {
  const { entries } = await cli('list');
  state.entries = entries;
  state.defs = new Map(entries.map(d => [d.id,d]));
  catalog(state, change);
  const file = await invoke('initial_graph');
  if (file) {
    Object.assign(state, await cli('read',file));
    state.selected = firstVisibleNode();
    showTab(state.selected ? 'inspector' : 'library');
    await refresh();
  }
  return await editor.reopen() || (file ? 'Ready' : 'Open a scene or create a new graph.');
});

function firstVisibleNode() {
  const members = new Set(state.graph.compositions.flatMap(group => group.members));
  return state.graph.nodes.find(node => !members.has(node.id))?.id;
}
