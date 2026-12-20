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

export function timeline(state, select) {
  const { frames, fps } = state.graph.settings;
  $('timeline').hidden = false;
  $('frame').max = frames - 1;
  $('fps').textContent = fps + ' fps';
  setFrame(state.frame);
  const clips = $('clips');
  clips.replaceChildren();
  for (const clip of state.graph.timeline) {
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
    row.append(el('span', clip.target), lane, el('span', clip.props.duration + ' f'));
    clips.append(row);
  }
}
