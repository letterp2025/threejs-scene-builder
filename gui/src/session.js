import { $ } from './ui.js';
import { workspace } from './workspace.js';
import { panelWindow } from './panel-window.js';
import { snapshot, restore } from './panel-state.js';
import { download, initPlayback } from './playback.js';
import { setFrame } from './timeline.js';

export function session(state, invoke, cli, { select, change, scope, exitFocus }) {
  const windows = new Map();
  let mediaSession;
  const requestFrame = frame => invoke('media_frame', { graphFile: state.file, session: mediaSession, frame });
  const playback = initPlayback(state, undefined, requestFrame);
  const layout = workspace(arrange);
  let busy = false;
  let plan;
  const boundsTimers = new Map();
  const closing = new Set();

  async function pause() {
    const preview = windows.get('viewer');
    if (!preview) return playback.pause();
    state.frame = await preview.request('pause');
    $('save').disabled = !plan;
  }

  async function task(action, recovering = false) {
    if (busy) return;
    busy = true;
    document.body.setAttribute('aria-busy', 'true');
    $('status').title = '';
    $('status').textContent = 'Working…';
    for (const child of windows.values()) child.send('busy', true);
    try {
      try { await pause(); }
      catch (error) {
        if (!recovering) throw error;
      }
      $('status').textContent = await action() || 'Ready';
    } catch (error) {
      $('status').textContent = String(error);
      $('status').title = String(error);
    } finally {
      busy = false;
      document.body.removeAttribute('aria-busy');
      for (const child of windows.values()) child.send('busy', false);
      const next = closing.values().next().value;
      if (next) {
        closing.delete(next);
        arrange('dock', next);
      }
    }
  }

  function sync(id, child, op, tab, view) {
    return child.request('sync', { state, op, tab, view, plan: id === 'viewer' ? plan : undefined });
  }

  async function refresh(op, tab) {
    state.revision++;
    if (mediaSession) await requestFrame(null);
    mediaSession = state.graph.nodes.some(n => n.ref === 'NODE-video-source') ? crypto.randomUUID() : null;
    plan = null;
    $('save').disabled = true;
    if (!windows.has('viewer')) playback.release();
    let error;
    if (state.graph.output) {
      try { plan = (await cli('playback', state.file)).plan; }
      catch (e) { error = e; }
    }
    state.overflow = [];
    try {
      const viewer = windows.get('viewer');
      const result = await (viewer ? sync('viewer', viewer, op, tab) : playback.load(plan));
      if (Array.isArray(result)) state.overflow = result;
    } catch (e) { error ??= e; }
    const warning = document.querySelector('.overflow-warning');
    if (warning) warning.hidden = !state.overflow.includes(state.selected);
    const updates = [...windows].filter(([id]) => id !== 'viewer').map(([id, child]) => sync(id, child, op, tab));
    const results = await Promise.allSettled(updates);
    if (error) throw error;
    for (const result of results) if (result.status === 'rejected') throw result.reason;
    $('save').disabled = !plan;
    if (!plan) return 'No output selected';
  }

  async function detach(id) {
    if (windows.has(id) || windows.size >= 2) return;
    const child = panelWindow(id, invoke, (panel, message) => {
      // The viewer needs its first picture before the new window is shown.
      if (panel === 'viewer' && message.action === 'pictures' && message.revision === state.revision) {
        const revision = state.revision;
        requestFrame(message.frame).then(value => child.send('pictures', { value, revision }),
          error => child.send('pictures', { error: String(error), revision }));
      } else receive(panel, message);
    });
    try {
      await child.open(layout.bounds(id));
      await sync(id, child, 'read', null, snapshot(id));
      await child.show();
    } catch (error) {
      await child.close();
      throw error;
    }
    windows.set(id, child);
    layout.float(id, true);
    if (id === 'viewer') {
      playback.release();
      $('save').disabled = !plan;
    }
  }

  async function dock(id, lost = false) {
    const child = windows.get(id);
    if (!child) return;
    let view;
    let warning;
    if (!lost) {
      try { view = await child.request('snapshot'); }
      catch { warning = 'Panel stopped responding. Recovered the docked view.'; }
    }
    if (id === 'viewer' && state.graph) {
      setFrame(state.frame);
      try { await playback.load(plan); }
      catch (error) { warning = String(error); }
    }
    windows.delete(id);
    layout.float(id, false);
    restore(id, view);
    await child.close();
    return warning;
  }

  function arrange(action, id) {
    if (busy) {
      if (action === 'dock') closing.add(id);
      return;
    }
    exitFocus();
    task(async () => {
      if (action === 'detach') return detach(id);
      if (action === 'dock') return dock(id);
      const warnings = [];
      for (const panel of [...windows.keys()]) warnings.push(await dock(panel));
      for (const timer of boundsTimers.values()) clearTimeout(timer);
      layout.reset();
      return warnings.filter(Boolean).join(' ');
    }, action === 'reset' || (action === 'dock' && id === 'viewer'));
  }

  function receive(id, message) {
    if (!windows.has(id)) return;
    const { action, selected, revision } = message;
    if (action === 'bounds') {
      clearTimeout(boundsTimers.get(id));
      boundsTimers.set(id, setTimeout(() => layout.setBounds(id, message.bounds), 150));
    } else if (action === 'closed') {
      dock(id, true).catch(error => { $('status').textContent = String(error); });
    } else if (action === 'dock') {
      arrange('dock', id);
    } else if (revision === state.revision) {
      if (action === 'frame' && id === 'viewer') {
        state.frame = message.frame;
        $('save').disabled = message.playing || !plan;
      } else if (!busy && action === 'select') select(selected);
      else if (!busy && action === 'scope' && id === 'network') scope(message.id);
      else if (!busy && action === 'change') {
        if (id === 'sidebar' || (id === 'network' && /^(highlight-|composition-)/.test(message.args[0]))) change(message.args, selected);
        else if (id === 'viewer' && message.args[0] === 'set' && message.args[1] === selected &&
          state.graph.timeline.some(clip => clip.id === selected && clip.ref === 'ANM-transition') &&
          message.args.slice(2).every(pair => /^(start|duration)=\d+$/.test(pair))) change(message.args, selected);
      }
    }
  }

  return {
    task, refresh,
    async reopen() {
      const errors = [];
      for (const id of layout.restore) {
        try { await detach(id); } catch (e) { errors.push(String(e)); layout.float(id, false); }
      }
      if (errors.length) return errors.join(' ');
    },
    focus(id) {
      if (id === 'network') pause().catch(error => { $('status').textContent = String(error); });
      layout.focus(id);
    },
    select(id) { for (const child of windows.values()) child.send('select', id); },
    scope(id) { for (const child of windows.values()) child.send('scope', id); },
    download: () => download(state, invoke, () => windows.get('viewer')?.request('capture') ?? playback.capture()),
  };
}
