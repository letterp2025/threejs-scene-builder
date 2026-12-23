import { $, el, button } from './ui.js';
import { ownership } from './runtime/motion.js';

export function setFrame(frame) {
  $('frame').value = frame;
  $('frameNumber').textContent = frame + ' / ' + $('frame').max;
}

export function setPlaying(playing) {
  const play = $('play');
  play.title = playing ? 'Pause' : 'Play';
  play.setAttribute('aria-label', play.title);
  play.classList.toggle('playing', playing);
  $('save').disabled = playing || $('frame').disabled;
}

function resizeHandles(lane, bar, clip, frames, change) {
  const { start, duration } = clip.props;
  const end = start + duration;
  // Keep the center of even a single-frame cut available for selection.
  lane.style.setProperty('--trim-width', 'min(7px, ' + 30 * duration / frames + '%)');
  for (const side of ['start', 'end']) {
    const handle = el('span', null, 'trim ' + side);
    handle.title = 'Drag ' + side + ' of transition';
    handle.style.left = 100 * (side === 'start' ? start : end) / frames + '%';
    handle.onpointerdown = event => {
      if (event.button !== 0) return;
      event.preventDefault();
      handle.setPointerCapture(event.pointerId);
      const width = lane.getBoundingClientRect().width;
      let first = start, after = end;
      function place() {
        bar.style.left = 100 * first / frames + '%';
        bar.style.width = 100 * (after - first) / frames + '%';
        handle.style.left = 100 * (side === 'start' ? first : after) / frames + '%';
        bar.textContent = after - first + ' f';
      }
      handle.onpointermove = e => {
        const delta = Math.round((e.clientX - event.clientX) * frames / width);
        if (side === 'start') first = Math.max(0, Math.min(end - 1, start + delta));
        else after = Math.min(frames, Math.max(start + 1, end + delta));
        place();
      };
      handle.onpointerup = e => {
        if (first !== start || after !== end)
          change(['set',clip.id,'start=' + first,'duration=' + (after - first)], clip.id);
        handle.releasePointerCapture(e.pointerId);
      };
      handle.onlostpointercapture = () => {
        handle.onpointermove = handle.onpointerup = null;
        first = start;
        after = end;
        place();
        bar.textContent = clip.id;
      };
    };
    lane.append(handle);
  }
}

export function timeline(state, select, change) {
  const { frames, fps } = state.graph.settings;
  $('timeline').hidden = false;
  $('frame').max = frames - 1;
  $('fps').textContent = fps + ' fps';
  setFrame(state.frame);
  const clips = $('clips');
  clips.replaceChildren();
  const scope = state.graph.compositions.find(group => group.id === state.openCompositionId);
  if (scope) {
    const name = state.graph.nodes.find(node => node.id === scope.id).props.name;
    const { frames, fps } = scope.settings;
    clips.append(el('small', name + ' · ' + frames + ' frames at ' + fps + ' fps'));
  }
  for (const clip of state.graph.timeline) {
    const owner = state.graph.compositions.find(group => group.members.includes(clip.target));
    if (owner !== scope) continue;
    const { frames } = scope?.settings ?? state.graph.settings;
    const row = el('div', null, 'track');
    const lane = el('div', null, 'lane');
    const bar = button(clip.id, () => select(clip.id));
    const tracks = state.defs.get(clip.ref).tracks;
    const p = clip.props;
    const range = ownership(tracks[0].mode, p, frames);
    function segment(start, end, label, style) {
      if (end <= start) return;
      const part = button(label, () => select(clip.id), style);
      part.title = clip.id + ' • ' + label + ' ' + start + '–' + (end - 1);
      part.style.left = 100 * start / frames + '%';
      part.style.width = 100 * (end - start) / frames + '%';
      lane.append(part);
    }
    segment(range.start, p.start, 'Before', 'held');
    const end = p.start + p.duration;
    if (p.exit) {
      segment(end, end + p.hold, 'Hold', 'held');
      segment(end + p.hold, end + p.hold + p.exit, 'Exit', 'exit');
    }
    segment(end + (p.hold ?? 0) + (p.exit ?? 0), range.end, 'Hold', 'held');
    bar.style.left = 100 * clip.props.start / frames + '%';
    bar.style.width = 100 * clip.props.duration / frames + '%';
    bar.setAttribute('aria-pressed', String(clip.id === state.selected));
    bar.title = clip.ref + ' → ' + state.defs.get(clip.ref).tracks.map(t => clip.target + '.' + t.key).join(', ');
    lane.append(bar);
    if (clip.ref === 'ANM-transition') resizeHandles(lane, bar, clip, frames, change);
    row.append(el('span', clip.target), lane, el('span', clip.props.duration + ' f'));
    clips.append(row);
  }
}
