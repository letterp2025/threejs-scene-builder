import { $ } from './ui.js';
import { atFrame } from './runtime/motion.js';
import { numericRate } from './runtime/time.js';
import { hidePreview, showPreview } from './preview.js';
import { setFrame, setPlaying } from './timeline.js';

export function initPlayback(state, report = () => {}, requestFrame) {
  let renderer;
  let plan;
  let request = null;
  let file;
  let pending;
  let current;
  let hasVideo;

  async function draw(base, frame) {
    const sample = atFrame(base, frame);
    if (hasVideo) {
      const { pictures, audioOmitted } = await requestFrame(frame);
      if (plan !== base) return;
      sample.pictures = pictures;
      $('fps').title = audioOmitted.length ? 'Audio omitted from ' + audioOmitted.join(', ') : 'Silent preview';
    }
    await renderer.draw(sample);
  }

  function pause() {
    if (request === null) return current;
    cancelAnimationFrame(request);
    request = null;
    setPlaying(false);
    report(state.frame, false);
    return current;
  }

  function disable() {
    pause();
    plan = null;
    pending = current = null;
    $('save').disabled = $('play').disabled = $('frame').disabled = true;
    hidePreview(file !== state.file);
  }

  async function load(next) {
    disable();
    file = state.file;
    renderer?.resetLayers();
    $('fps').title = '';
    if (!state.graph.output) {
      $('welcome').textContent = state.graph.nodes.length
        ? 'Choose a layer as output in Inspector.' : 'Add an element or node from Library.';
      return 'No output selected';
    }
    $('welcome').textContent = 'Preparing preview…';
    try {
      renderer = await import('./runtime/render.js');
      plan = next;
      hasVideo = next.operations.some(op => op.implementation === 'videoSource');
      await draw(plan, state.frame);
      showPreview(renderer.canvas, plan.settings.pixelAspectRatio);
      $('save').disabled = $('frame').disabled = false;
      $('play').disabled = plan.settings.frames < 2;
      return renderer.overflowingTitles();
    } catch (error) {
      $('welcome').textContent = 'Preview unavailable. Check the scene and reload.';
      throw error;
    }
  }

  // Coalesce playback ticks while decoding. Always draw the last requested seek.
  async function drain(base) {
    while (base === plan && pending != null) {
      const frame = pending;
      pending = null;
      await draw(base, frame);
    }
  }

  function seek(frame) {
    state.frame = frame;
    setFrame(frame);
    report(frame, request !== null);
    pending = frame;
    if (current) return;
    const base = plan;
    current = drain(base).catch(error => {
      if (base !== plan) return;
      disable();
      $('welcome').textContent = 'Preview unavailable. Reload the scene.';
      $('status').textContent = String(error);
    }).finally(() => { if (base === plan) current = null; });
  }

  $('frame').oninput = () => {
    pause();
    seek($('frame').valueAsNumber);
  };

  $('play').onclick = () => {
    if (request !== null) return pause();
    const { frames, fps } = plan.settings;
    if (state.frame === frames - 1) seek(0);
    const first = state.frame;
    const start = performance.now();
    setPlaying(true);
    report(state.frame, true);
    function tick(now) {
      const elapsed = Math.max(0, now - start);
      const frame = Math.min(frames - 1, first + Math.floor(elapsed * numericRate(fps) / 1000));
      if (frame !== state.frame) seek(frame);
      if (frame === frames - 1) pause();
      else request = requestAnimationFrame(tick);
    }
    request = requestAnimationFrame(tick);
  };

  async function capture() {
    // Redraw immediately before capture because WebGL can discard the presented buffer.
    await current;
    await draw(plan, state.frame);
    const blob = await new Promise(resolve => renderer.canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('PNG capture failed');
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('Could not read captured PNG'));
      reader.onerror = () => reject(reader.error || new Error('Could not read captured PNG'));
      reader.readAsDataURL(blob);
    });
  }

  function release() {
    disable();
    renderer?.resetLayers();
  }

  return { load, pause, capture, release };
}

export async function download(state, invoke, capture) {
  const path = await invoke('choose_png_export', { graphFile: state.file, frame: state.frame });
  if (!path) return;
  const dataUrl = await capture();
  return 'Exported ' + await invoke('write_png', { path, dataUrl });
}
