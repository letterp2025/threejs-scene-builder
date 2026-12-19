import { $, el, button } from './ui.js';

export function timeline(state, seek, select) {
  const pane = $('timeline');
  const { frames, fps } = state.graph.settings;
  const line = el('div', null, 'track');
  const label = el('span');
  const range = el('input');
  range.type = 'range';
  range.min = 0;
  range.max = frames - 1;
  range.value = state.frame;
  range.ariaLabel = 'Frame';
  range.oninput = () => { label.textContent = 'Frame ' + range.value + ' / ' + (frames - 1); };
  range.oninput();
  range.onchange = () => seek(Number(range.value));
  line.append(label, range, el('span', fps + ' fps'));
  pane.replaceChildren(line);
  for (const clip of state.graph.timeline) {
    const row = el('div', null, 'track');
    const lane = el('div',null,'lane');
    const bar = button(clip.id, () => select(clip.id));
    bar.style.left = 100 * clip.props.start / frames + '%';
    bar.style.width = 100 * clip.props.duration / frames + '%';
    bar.title = clip.ref + ' → ' + state.defs.get(clip.ref).tracks.map(t => clip.target + '.' + t.key).join(', ');
    lane.append(bar);
    row.append(el('span', clip.target), lane, el('span', clip.props.duration + ' f'));
    pane.append(row);
  }
  if (!state.graph.timeline.length) pane.append(el('p','Select a node and choose an animation to add a track.'));
}
