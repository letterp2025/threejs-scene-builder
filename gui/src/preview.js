import { $ } from './ui.js';

const monitor = $('monitor');
const stage = $('previewStage');
const image = $('preview');
const welcome = $('welcome');
const zoomLabel = $('previewZoomValue');

const MIN_ZOOM = 1;
const MAX_ZOOM = 8;
let zoom = 1;
let panX = 0;
let panY = 0;
let fitWidth = 0;
let fitHeight = 0;
let previousRatio = 0;
let onFocusMode;
let initialized = false;
let drag = null;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function imageReady() {
  return !stage.hidden && image.complete && image.naturalWidth > 0;
}

function pointerOverImage(event) {
  if (!imageReady()) return false;
  const rect = stage.getBoundingClientRect();
  return event.clientX >= rect.left && event.clientX <= rect.right
    && event.clientY >= rect.top && event.clientY <= rect.bottom;
}

function frameRect() {
  const horizontalPadding = 32;
  const verticalPadding = 32;
  const availableWidth = Math.max(1, monitor.clientWidth - horizontalPadding);
  const availableHeight = Math.max(1, monitor.clientHeight - verticalPadding);
  const ratio = image.naturalWidth / image.naturalHeight;
  fitWidth = Math.min(availableWidth, availableHeight * ratio);
  fitHeight = fitWidth / ratio;
  if (fitHeight > availableHeight) {
    fitHeight = availableHeight;
    fitWidth = fitHeight * ratio;
  }
  return {
    left: (monitor.clientWidth - fitWidth) / 2,
    top: (monitor.clientHeight - fitHeight) / 2,
  };
}

function clampPan() {
  const origin = frameRect();
  const width = fitWidth * zoom;
  const height = fitHeight * zoom;
  if (width <= monitor.clientWidth) panX = (monitor.clientWidth - width) / 2 - origin.left;
  else panX = clamp(panX, monitor.clientWidth - origin.left - width, -origin.left);
  if (height <= monitor.clientHeight) panY = (monitor.clientHeight - height) / 2 - origin.top;
  else panY = clamp(panY, monitor.clientHeight - origin.top - height, -origin.top);
}

function layout() {
  if (!imageReady() || !monitor.clientWidth || !monitor.clientHeight) return;
  const origin = frameRect();
  clampPan();
  stage.style.width = `${fitWidth * zoom}px`;
  stage.style.height = `${fitHeight * zoom}px`;
  stage.style.left = `${origin.left + panX}px`;
  stage.style.top = `${origin.top + panY}px`;
  stage.classList.toggle('is-zoomed', zoom > 1.001);
  zoomLabel.textContent = `${Math.round(zoom * 100)}%`;
  $('previewZoomOut').disabled = zoom <= MIN_ZOOM + 0.001;
  $('previewZoomIn').disabled = zoom >= MAX_ZOOM - 0.001;
  $('previewFit').disabled = zoom <= MIN_ZOOM + 0.001 && Math.abs(panX) < 1 && Math.abs(panY) < 1;
  monitor.setAttribute('aria-label', `Rendered preview at ${Math.round(zoom * 100)} percent zoom`);
}

function setZoom(next, clientX, clientY) {
  if (!imageReady()) return;
  const rect = monitor.getBoundingClientRect();
  const pointerX = clamp(clientX - rect.left, 0, monitor.clientWidth);
  const pointerY = clamp(clientY - rect.top, 0, monitor.clientHeight);
  const origin = frameRect();
  const imageX = (pointerX - origin.left - panX) / zoom;
  const imageY = (pointerY - origin.top - panY) / zoom;
  zoom = clamp(next, MIN_ZOOM, MAX_ZOOM);
  panX = pointerX - origin.left - imageX * zoom;
  panY = pointerY - origin.top - imageY * zoom;
  layout();
}

function zoomAtCenter(multiplier) {
  const rect = monitor.getBoundingClientRect();
  setZoom(zoom * multiplier, rect.left + rect.width / 2, rect.top + rect.height / 2);
}

function fitImage() {
  if (!imageReady()) return;
  zoom = MIN_ZOOM;
  panX = 0;
  panY = 0;
  layout();
}

export function initPreview(focusMode) {
  if (initialized) return;
  initialized = true;
  onFocusMode = focusMode;
  $('previewZoomIn').addEventListener('click', () => zoomAtCenter(1.25));
  $('previewZoomOut').addEventListener('click', () => zoomAtCenter(0.8));
  $('previewFit').addEventListener('click', fitImage);
  $('previewFocus').addEventListener('click', () => onFocusMode());
  monitor.addEventListener('wheel', (event) => {
    if (!pointerOverImage(event)) return;
    event.preventDefault();
    setZoom(zoom * Math.exp(-event.deltaY * 0.0015), event.clientX, event.clientY);
  }, { passive: false });
  monitor.addEventListener('pointerdown', (event) => {
    if (!pointerOverImage(event) || zoom <= 1.001 || event.button !== 0) return;
    event.preventDefault();
    monitor.setPointerCapture(event.pointerId);
    drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, panX, panY };
    stage.classList.add('is-panning');
  });
  monitor.addEventListener('pointermove', (event) => {
    if (!drag || drag.pointerId !== event.pointerId) return;
    panX = drag.panX + event.clientX - drag.x;
    panY = drag.panY + event.clientY - drag.y;
    layout();
  });
  const stopDrag = (event) => {
    if (!drag || drag.pointerId !== event.pointerId) return;
    drag = null;
    stage.classList.remove('is-panning');
  };
  monitor.addEventListener('pointerup', stopDrag);
  monitor.addEventListener('pointercancel', stopDrag);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(layout).observe(monitor);
  if (!imageReady()) {
    $('previewZoomIn').disabled = true;
    $('previewZoomOut').disabled = true;
    $('previewFit').disabled = true;
  }
}

export function showPreview(source) {
  const oldRatio = previousRatio;
  image.onload = () => {
    const ratio = image.naturalWidth / image.naturalHeight;
    if (oldRatio && Math.abs(ratio - oldRatio) > 0.001) {
      zoom = MIN_ZOOM;
      panX = 0;
      panY = 0;
    }
    previousRatio = ratio;
    stage.hidden = false;
    welcome.hidden = true;
    layout();
  };
  image.onerror = () => {
    hidePreview(false);
  };
  image.src = source;
}

export function hidePreview(reset = false) {
  stage.hidden = true;
  welcome.hidden = false;
  if (reset) {
    zoom = MIN_ZOOM;
    panX = 0;
    panY = 0;
    previousRatio = 0;
  }
  $('previewZoomIn').disabled = true;
  $('previewZoomOut').disabled = true;
  $('previewFit').disabled = true;
  zoomLabel.textContent = 'Fit';
}
