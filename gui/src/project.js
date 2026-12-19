import { $, el } from './ui.js';
import { propertyForm } from './properties.js';

const fields = {
  width: { label: 'Width (px)', type: 'integer' },
  height: { label: 'Height (px)', type: 'integer' },
  fps: { label: 'Frame rate (fps)' },
  frames: { label: 'Total frames', type: 'integer' },
};

export function project(state, change) {
  const settings = state.graph.settings;
  const form = propertyForm(settings, fields, pairs => change(['settings', ...pairs], state.selected));
  const duration = el('p');
  form.oninput = () => {
    const seconds = form.elements.frames.valueAsNumber / form.elements.fps.valueAsNumber;
    duration.textContent = Number.isFinite(seconds) && seconds > 0 ? 'Duration  ' + seconds.toFixed(2) + ' s' : '';
  };
  form.oninput();
  form.lastElementChild.before(duration);
  $('project').replaceChildren(el('h3', 'Project settings'), form);
}
