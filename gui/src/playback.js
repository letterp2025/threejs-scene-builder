import { $ } from './ui.js';
import { atFrame } from './runtime/motion.js';
import { hidePreview, showPreview } from './preview.js';
import { setFrame, setPlaying } from './timeline.js';

export function initPlayback(state, cli, invoke) {
  let renderer;
  let plan;
  let request = null;
  let file;

  function pause() {
    if (request === null) return;
    cancelAnimationFrame(request);
    request = null;
    setPlaying(false);
  }

  function disable() {
    pause();
    plan = null;
    $('save').disabled = $('play').disabled = $('frame').disabled = true;
    hidePreview(file !== state.file);
  }

  async function load() {
    disable();
    file = state.file;
    renderer?.resetLayers();
    if (!state.graph.output) {
      $('welcome').textContent = state.graph.nodes.length
        ? 'Choose a layer as output in Inspector.' : 'Add an element or node from Library.';
      return 'No output selected';
    }
    $('welcome').textContent = 'Preparing preview…';
    try {
      renderer = await import('./runtime/render.js');
      const result = await cli('playback', file);
      await renderer.draw(atFrame(result.plan, state.frame));
      plan = result.plan;
      showPreview(renderer.canvas);
      $('save').disabled = $('frame').disabled = false;
      $('play').disabled = plan.settings.frames < 2;
    } catch (error) {
      $('welcome').textContent = 'Preview unavailable. Check the scene and reload.';
      throw error;
    }
  }

  // After the initial draw all textures are resident. Only update the playhead and canvas.
  function seek(frame) {
    state.frame = frame;
    setFrame(frame);
    renderer.draw(atFrame(plan, frame)).catch(error => {
      disable();
      $('welcome').textContent = 'Preview unavailable. Reload the scene.';
      $('status').textContent = String(error);
    });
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
    function tick(now) {
      const elapsed = Math.max(0, now - start);
      const frame = Math.min(frames - 1, first + Math.floor(elapsed * fps / 1000));
      if (frame !== state.frame) seek(frame);
      if (frame === frames - 1) pause();
      else request = requestAnimationFrame(tick);
    }
    request = requestAnimationFrame(tick);
  };

  async function download() {
    const path = await invoke('choose_png_export', { graphFile: file, frame: state.frame });
    if (!path) return;

    // Redraw immediately before capture because WebGL can discard the presented buffer.
    await renderer.draw(atFrame(plan, state.frame));
    const blob = await new Promise(resolve => renderer.canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('PNG capture failed');
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('Could not read captured PNG'));
      reader.onerror = () => reject(reader.error || new Error('Could not read captured PNG'));
      reader.readAsDataURL(blob);
    });
    const savedPath = await invoke('write_png', { path, dataUrl });
    return 'Exported ' + savedPath;
  }

  return { load, pause, download };
}
