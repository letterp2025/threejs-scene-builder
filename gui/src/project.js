import { $, el } from './ui.js';
import { propertyForm } from './properties.js';
import { numericRate } from './runtime/time.js';

const fields = {
  width: { label: 'Width (px)', type: 'integer' },
  height: { label: 'Height (px)', type: 'integer' },
  pixelAspectRatio: { label: 'Pixel aspect ratio', type: 'number' },
  fps: { label: 'Frame rate (fps)', help: 'Enter a number or fraction', unit: 'e.g. 30000/1001' },
  frames: { label: 'Total frames', type: 'integer' },
};

export function project(state, change) {
  const settings = state.graph.settings;
  const form = propertyForm({ ...settings, fps: String(settings.fps) }, fields, pairs => change(['settings', ...pairs], state.selected));
  const duration = el('p');
  form.oninput = () => {
    const value = form.elements.fps.value;
    let fps;
    try { fps = numericRate(value.includes('/') ? value : Number(value)); } catch { fps = NaN; }
    const seconds = form.elements.frames.valueAsNumber / fps;
    duration.textContent = Number.isFinite(seconds) && seconds > 0 ? 'Duration  ' + seconds.toFixed(2) + ' s' : '';
  };
  form.oninput();
  form.lastElementChild.before(duration);
  $('project').replaceChildren(el('h3', 'Project settings'), form);
}
