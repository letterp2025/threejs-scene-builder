import { $, el, button } from './ui.js';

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
    bar.style.left = 100 * clip.props.start / frames + '%';
    bar.style.width = 100 * clip.props.duration / frames + '%';
    bar.setAttribute('aria-pressed', String(clip.id === state.selected));
    bar.title = clip.ref + ' → ' + state.defs.get(clip.ref).tracks.map(t => clip.target + '.' + t.key).join(', ');
    lane.append(bar);
    row.append(el('span', clip.target), lane, el('span', clip.props.duration + ' f'));
    clips.append(row);
  }
}
