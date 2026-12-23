import { $ } from './ui.js';
import { initNavigation, showTab } from './navigation.js';
import { solo } from './workspace.js';
import { initGraph, graphView } from './graph.js';
import { initPreview } from './preview.js';
import { initPlayback } from './playback.js';
import { timeline } from './timeline.js';
import { catalog } from './catalog.js';
import { inspector } from './inspector.js';
import { project } from './project.js';
import { restore, snapshot } from './panel-state.js';

const { id, token } = window.__SCENE_PANEL__;
const channel = new BroadcastChannel(token);
const state = {};
const send = (action, data = {}) => channel.postMessage({ action, revision: state.revision, ...data });
const select = selected => send('select', { selected });
const change = (args, selected) => send('change', { args, selected });

solo(id, () => send('dock'));
let playback;
let pendingPicture;
function requestFrame(frame) {
  return new Promise((resolve, reject) => {
    pendingPicture = { resolve, reject };
    send('pictures', { frame });
  });
}
if (id === 'viewer') {
  initPreview();
  playback = initPlayback(state, (frame, playing) => send('frame', { frame, playing }), requestFrame);
} else if (id === 'network') {
  initGraph(undefined, id => send('scope', { id }));
} else {
  initNavigation();
  $('search').oninput = () => catalog(state, change);
}

function draw(op) {
  if (id === 'sidebar') {
    catalog(state, change);
    if (!state.graph) return;
    if (op !== 'settings') inspector(state, change);
    if (op === 'settings' || op === 'read') project(state, change);
  } else if (id === 'network') graphView(state, select, change);
  else if (state.graph) {
    const { width, height } = state.graph.settings;
    $('resolution').textContent = width + ' × ' + height;
    timeline(state, select, change);
  }
}

async function handle(action, data) {
  switch (action) {
    case 'pictures':
      if (data.revision !== state.revision) return;
      if (data.error) pendingPicture?.reject(new Error(data.error));
      else pendingPicture?.resolve(data.value);
      pendingPicture = null;
      break;
    case 'sync':
      Object.assign(state, data.state);
      draw(data.op);
      if (data.tab && id === 'sidebar') showTab(data.tab);
      if (playback && state.graph) {
        const overflow = await playback.load(data.plan);
        restore(id, data.view);
        return overflow;
      }
      restore(id, data.view);
      break;
    case 'scope':
      state.openCompositionId = data;
      draw('scope');
      break;
    case 'select':
      if (state.selected !== data) {
        state.selected = data;
        draw('select');
      }
      if (id === 'sidebar') showTab('inspector');
      break;
    case 'busy':
      document.body.inert = data;
      break;
    case 'pause':
      await playback.pause();
      return state.frame;
    case 'capture':
      return playback.capture();
    case 'snapshot':
      return snapshot(id);
  }
}

channel.onmessage = async ({ data: { seq, action, data } }) => {
  try {
    const value = await handle(action, data);
    if (seq != null) channel.postMessage({ seq, value });
  } catch (error) {
    channel.postMessage({ seq, error: String(error) });
  }
};
channel.postMessage({ seq: 0 });
