import { $, el, button } from './ui.js';

const CARD_WIDTH = 248;
const CARD_HEIGHT = 136;
const HORIZONTAL_GAP = 104;
const VERTICAL_GAP = 42;
const PADDING = 48;
const ANIMATION_GAP = 76;
const MIN_ZOOM = 0.05;
const MAX_ZOOM = 2.5;

const viewport = $('graph');
const sizer = $('graphSizer');
const canvas = $('graphCanvas');
const edgeLayer = $('graphEdges');
const nodeLayer = $('graphNodes');
let graphState;
let selectNode;
let zoom = 1;
let fitOnResize = true;
let worldWidth = 540;
let worldHeight = 280;
let canvasOffsetX = 0;
let canvasOffsetY = 0;
let layoutKey = '';
let selectedEdgeKey = null;
let initialized = false;

function svgElement(name, attributes = {}) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  return node;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function makeLayout(state) {
  const graph = state.graph;
  const nodes = graph.nodes;
  const ranks = new Map(nodes.map((node) => [node.id, 0]));

  for (let pass = 0; pass < nodes.length; pass += 1) {
    let changed = false;
    for (const edge of graph.links) {
      if (!ranks.has(edge.from.split('.')[0]) || !ranks.has(edge.to.split('.')[0])) continue;
      const source = edge.from.split('.')[0];
      const destination = edge.to.split('.')[0];
      const next = ranks.get(source) + 1;
      if (next > ranks.get(destination)) {
        ranks.set(destination, next);
        changed = true;
      }
    }
    if (!changed) break;
  }

  const columns = new Map();
  for (const node of nodes) {
    const rank = ranks.get(node.id) ?? 0;
    if (!columns.has(rank)) columns.set(rank, []);
    columns.get(rank).push(node);
  }
  const maxRank = Math.max(0, ...columns.keys());
  const maxRows = Math.max(1, ...[...columns.values()].map((column) => column.length));
  const stepY = CARD_HEIGHT + VERTICAL_GAP;
  const stepX = CARD_WIDTH + HORIZONTAL_GAP;
  const positions = new Map();

  for (const [rank, column] of columns) {
    const offsetY = (maxRows - column.length) * stepY / 2;
    column.forEach((node, index) => {
      positions.set(node.id, {
        x: PADDING + rank * stepX,
        y: PADDING + offsetY + index * stepY,
      });
    });
  }

  const sceneBottom = PADDING + maxRows * stepY - VERTICAL_GAP;
  const clipsByTarget = new Map();
  for (const clip of graph.timeline) {
    if (!positions.has(clip.target)) continue;
    if (!clipsByTarget.has(clip.target)) clipsByTarget.set(clip.target, []);
    clipsByTarget.get(clip.target).push(clip);
  }
  const animationTop = sceneBottom + ANIMATION_GAP;
  for (const [groupIndex, [target, clips]] of [...clipsByTarget.entries()].entries()) {
    const targetPosition = positions.get(target);
    clips.forEach((clip, index) => {
      positions.set(clip.id, {
        x: targetPosition.x + index * stepX,
        y: animationTop + groupIndex * stepY,
      });
    });
  }

  const clipRows = clipsByTarget.size;
  const animationBottom = clipRows ? animationTop + clipRows * stepY - VERTICAL_GAP : sceneBottom;
  const lastSceneX = PADDING + maxRank * stepX + CARD_WIDTH;
  const maxX = Math.max(lastSceneX, ...[...positions.values()].map((position) => position.x + CARD_WIDTH));
  return {
    positions,
    width: Math.max(540, maxX + PADDING),
    height: Math.max(280, Math.max(sceneBottom, animationBottom) + PADDING),
    animationTop,
    hasAnimations: clipRows > 0,
  };
}

function getOffset() {
  canvasOffsetX = Math.max(0, (viewport.clientWidth - worldWidth * zoom) / 2);
  canvasOffsetY = Math.max(0, (viewport.clientHeight - worldHeight * zoom) / 2);
}

function updateSurface() {
  if (!viewport || !sizer || !canvas) return;
  getOffset();
  sizer.style.width = `${Math.max(viewport.clientWidth, worldWidth * zoom)}px`;
  sizer.style.height = `${Math.max(viewport.clientHeight, worldHeight * zoom)}px`;
  canvas.style.width = `${worldWidth}px`;
  canvas.style.height = `${worldHeight}px`;
  canvas.style.left = `${canvasOffsetX}px`;
  canvas.style.top = `${canvasOffsetY}px`;
  canvas.style.transform = `scale(${zoom})`;
  $('graphZoomValue').textContent = `${Math.round(zoom * 100)}%`;
}

function fitGraph() {
  if (!viewport || !worldWidth || !worldHeight || !viewport.clientWidth || !viewport.clientHeight) return;
  const availableWidth = Math.max(1, viewport.clientWidth - PADDING * 2);
  const availableHeight = Math.max(1, viewport.clientHeight - PADDING * 2);
  zoom = clamp(Math.min(availableWidth / worldWidth, availableHeight / worldHeight, 1.25), MIN_ZOOM, MAX_ZOOM);
  fitOnResize = true;
  updateSurface();
  viewport.scrollLeft = 0;
  viewport.scrollTop = 0;
}

function resizeGraph() {
  if (!viewport.clientWidth || !viewport.clientHeight) return;
  if (fitOnResize) {
    fitGraph();
    return;
  }
  const centerX = (viewport.scrollLeft + viewport.clientWidth / 2 - canvasOffsetX) / zoom;
  const centerY = (viewport.scrollTop + viewport.clientHeight / 2 - canvasOffsetY) / zoom;
  updateSurface();
  viewport.scrollLeft = canvasOffsetX + centerX * zoom - viewport.clientWidth / 2;
  viewport.scrollTop = canvasOffsetY + centerY * zoom - viewport.clientHeight / 2;
}

function setZoom(nextZoom, clientX, clientY) {
  if (!viewport.clientWidth || !viewport.clientHeight) return;
  const rect = viewport.getBoundingClientRect();
  const pointerX = clamp(clientX - rect.left, 0, viewport.clientWidth);
  const pointerY = clamp(clientY - rect.top, 0, viewport.clientHeight);
  const worldX = (viewport.scrollLeft + pointerX - canvasOffsetX) / zoom;
  const worldY = (viewport.scrollTop + pointerY - canvasOffsetY) / zoom;
  zoom = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);
  fitOnResize = false;
  updateSurface();
  viewport.scrollLeft = canvasOffsetX + worldX * zoom - pointerX;
  viewport.scrollTop = canvasOffsetY + worldY * zoom - pointerY;
}

function zoomAtCenter(multiplier) {
  const rect = viewport.getBoundingClientRect();
  setZoom(zoom * multiplier, rect.left + rect.width / 2, rect.top + rect.height / 2);
}

function kindLabel(kind) {
  return ({ element: 'Element', node: 'Node', animation: 'Animation' })[kind] ?? kind;
}

function addCard(state, item, position, selectedId, select) {
  const def = state.defs.get(item.ref);
  const kind = def?.kind ?? 'node';
  const card = button('', () => select(item.id), `graph-card ${kind}`);
  card.style.left = `${position.x}px`;
  card.style.top = `${position.y}px`;
  card.dataset.nodeId = item.id;
  card.setAttribute('aria-pressed', String(item.id === selectedId));

  const incoming = state.graph.links.filter((edge) => edge.to.startsWith(`${item.id}.`));
  const outgoing = state.graph.links.filter((edge) => edge.from.startsWith(`${item.id}.`));
  const isOutput = state.graph.output?.startsWith(`${item.id}.`);
  const status = el('span', '', 'graph-card-status');
  if (isOutput) status.append(el('span', 'Output', 'graph-card-badge output'));
  if (item.target) status.append(el('span', `Animates ${item.target}`, 'graph-card-badge target'));
  const top = el('span', null, 'graph-card-top');
  top.append(el('span', kindLabel(kind), 'graph-card-kind'));
  top.append(status);

  card.append(top, el('span', item.id, 'graph-card-title'));
  card.append(el('span', `${item.ref}  |  v${item.version}`, 'graph-card-ref'));
  if (def?.description) card.append(el('span', def.description, 'graph-card-description'));

  const ports = el('span', null, 'graph-card-ports');
  const portNames = [
    ...incoming.map((edge) => `in ${edge.to.split('.')[1]}`),
    ...outgoing.map((edge) => `out ${edge.from.split('.')[1]}`),
  ];
  for (const name of portNames.slice(0, 3)) ports.append(el('span', name, 'graph-port'));
  if (portNames.length > 3) ports.append(el('span', `+${portNames.length - 3}`, 'graph-port more'));
  if (ports.childElementCount) card.append(ports);

  const relationText = item.target
    ? `Targets ${item.target}`
    : `${incoming.length} incoming, ${outgoing.length} outgoing connections`;
  card.title = `${item.id} | ${def?.id ?? item.ref} | ${relationText}`;
  card.setAttribute('aria-label', `${item.id}, ${kindLabel(kind)}, ${def?.id ?? item.ref}. ${relationText}${isOutput ? '. Scene output.' : ''} Select to inspect.`);
  return card;
}

function edgePoint(position, index, count, side) {
  return {
    x: position.x + (side === 'right' ? CARD_WIDTH : 0),
    y: position.y + CARD_HEIGHT * (index + 1) / (count + 1),
  };
}

function toggleEdgeSelection(key) {
  selectedEdgeKey = selectedEdgeKey === key ? null : key;
  renderGraph(graphState, selectNode);
  requestAnimationFrame(() => {
    const path = [...edgeLayer.querySelectorAll('.graph-edge')].find((edge) => edge.dataset.edgeKey === key);
    path?.focus({ preventScroll: true });
  });
}

function addPortMarker(point, type) {
  const marker = el('span', null, `graph-port-marker ${type}`);
  marker.style.left = `${point.x}px`;
  marker.style.top = `${point.y}px`;
  nodeLayer.append(marker);
}

function addDataEdges(state, positions) {
  const graph = state.graph;
  const outgoing = new Map();
  const incoming = new Map();
  for (const edge of graph.links) {
    const sourceId = edge.from.split('.')[0];
    const destinationId = edge.to.split('.')[0];
    if (!positions.has(sourceId) || !positions.has(destinationId)) continue;
    if (!outgoing.has(sourceId)) outgoing.set(sourceId, []);
    if (!incoming.has(destinationId)) incoming.set(destinationId, []);
    outgoing.get(sourceId).push(edge);
    incoming.get(destinationId).push(edge);
  }

  for (const edge of graph.links) {
    const sourceId = edge.from.split('.')[0];
    const destinationId = edge.to.split('.')[0];
    const source = positions.get(sourceId);
    const destination = positions.get(destinationId);
    if (!source || !destination) continue;
    const sourceEdges = outgoing.get(sourceId);
    const destinationEdges = incoming.get(destinationId);
    const start = edgePoint(source, sourceEdges.indexOf(edge), sourceEdges.length, 'right');
    const end = edgePoint(destination, destinationEdges.indexOf(edge), destinationEdges.length, 'left');
    const bend = Math.max(44, (end.x - start.x) * 0.48);
    const key = `data|${edge.from}|${edge.to}`;
    const path = svgElement('path', {
      class: `graph-edge data-edge${selectedEdgeKey === key ? ' is-selected' : ''}`,
      d: `M ${start.x} ${start.y} C ${start.x + bend} ${start.y}, ${end.x - bend} ${end.y}, ${end.x} ${end.y}`,
      'marker-end': 'url(#graph-arrow-data)',
      tabindex: 0,
      role: 'button',
      'aria-pressed': String(selectedEdgeKey === key),
      'aria-label': `${edge.from} connects to ${edge.to}`,
    });
    path.dataset.edgeKey = key;
    const title = svgElement('title');
    title.textContent = `${edge.from} → ${edge.to}`;
    path.append(title);
    path.addEventListener('pointerenter', () => setEdgeActive(path, sourceId, destinationId));
    path.addEventListener('pointerleave', () => clearEdgeActive(path, sourceId, destinationId));
    path.addEventListener('focus', () => setEdgeActive(path, sourceId, destinationId));
    path.addEventListener('blur', () => clearEdgeActive(path, sourceId, destinationId));
    path.addEventListener('click', () => toggleEdgeSelection(key));
    path.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        toggleEdgeSelection(key);
      }
    });
    edgeLayer.append(path);
    addPortMarker(start, 'data-port');
    addPortMarker(end, 'data-port');
  }
}

function setEdgeActive(path, sourceId, destinationId) {
  path.classList.add('is-active');
  edgeLayer.classList.add('has-active-edge');
  for (const id of [sourceId, destinationId]) nodeLayer.querySelector(`[data-node-id="${CSS.escape(id)}"]`)?.classList.add('is-related');
}

function clearEdgeActive(path, sourceId, destinationId) {
  path.classList.remove('is-active');
  edgeLayer.classList.remove('has-active-edge');
  const selectedEndpoints = selectedEdgeEndpoints();
  for (const id of [sourceId, destinationId]) {
    if (!selectedEndpoints.has(id)) nodeLayer.querySelector(`[data-node-id="${CSS.escape(id)}"]`)?.classList.remove('is-related');
  }
}

function selectedEdgeEndpoints() {
  if (!selectedEdgeKey) return new Set();
  const [type, source, destination] = selectedEdgeKey.split('|');
  if (type === 'data') return new Set([source.split('.')[0], destination.split('.')[0]]);
  if (type === 'animation') return new Set([source, destination]);
  return new Set();
}

function addAnimationEdges(state, positions) {
  const clipsByTarget = new Map();
  for (const clip of state.graph.timeline) {
    if (!clipsByTarget.has(clip.target)) clipsByTarget.set(clip.target, []);
    clipsByTarget.get(clip.target).push(clip);
  }
  for (const clip of state.graph.timeline) {
    const animation = positions.get(clip.id);
    const target = positions.get(clip.target);
    if (!animation || !target) continue;
    const start = { x: animation.x + CARD_WIDTH / 2, y: animation.y };
    const clips = clipsByTarget.get(clip.target);
    const clipIndex = clips.indexOf(clip);
    const end = { x: target.x + CARD_WIDTH * (clipIndex + 1) / (clips.length + 1), y: target.y + CARD_HEIGHT };
    const bend = Math.max(48, Math.abs(start.y - end.y) * 0.45);
    const key = `animation|${clip.id}|${clip.target}`;
    const path = svgElement('path', {
      class: `graph-edge animation-edge${selectedEdgeKey === key ? ' is-selected' : ''}`,
      d: `M ${start.x} ${start.y} C ${start.x} ${start.y - bend}, ${end.x} ${end.y + bend}, ${end.x} ${end.y}`,
      'marker-end': 'url(#graph-arrow-animation)',
      tabindex: 0,
      role: 'button',
      'aria-pressed': String(selectedEdgeKey === key),
      'aria-label': `${clip.id} animation targets ${clip.target}`,
    });
    path.dataset.edgeKey = key;
    const title = svgElement('title');
    title.textContent = `${clip.id} → ${clip.target}`;
    path.append(title);
    path.addEventListener('pointerenter', () => setEdgeActive(path, clip.id, clip.target));
    path.addEventListener('pointerleave', () => clearEdgeActive(path, clip.id, clip.target));
    path.addEventListener('focus', () => setEdgeActive(path, clip.id, clip.target));
    path.addEventListener('blur', () => clearEdgeActive(path, clip.id, clip.target));
    path.addEventListener('click', () => toggleEdgeSelection(key));
    path.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        toggleEdgeSelection(key);
      }
    });
    edgeLayer.append(path);
    addPortMarker(start, 'animation-port');
    addPortMarker(end, 'animation-port');
  }
}

function renderGraph(state, select) {
  graphState = state;
  selectNode = select;
  if (!state?.graph) return;
  const layout = makeLayout(state);
  worldWidth = layout.width;
  worldHeight = layout.height;
  edgeLayer.setAttribute('viewBox', `0 0 ${worldWidth} ${worldHeight}`);
  edgeLayer.setAttribute('width', String(worldWidth));
  edgeLayer.setAttribute('height', String(worldHeight));
  edgeLayer.classList.remove('has-active-edge');
  const edgeKeys = new Set([
    ...state.graph.links.map((edge) => `data|${edge.from}|${edge.to}`),
    ...state.graph.timeline.map((clip) => `animation|${clip.id}|${clip.target}`),
  ]);
  if (selectedEdgeKey && !edgeKeys.has(selectedEdgeKey)) selectedEdgeKey = null;
  edgeLayer.classList.toggle('has-selected-edge', Boolean(selectedEdgeKey));
  edgeLayer.replaceChildren();
  nodeLayer.replaceChildren();

  const defs = svgElement('defs');
  for (const [id, color] of [['graph-arrow-data', '#91a0b2'], ['graph-arrow-animation', '#bda0ff']]) {
    const marker = svgElement('marker', { id, viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' });
    marker.append(svgElement('path', { d: 'M 0 0 L 10 5 L 0 10 z', fill: color }));
    defs.append(marker);
  }
  edgeLayer.append(defs);

  if (layout.hasAnimations) {
    const lane = el('span', 'Animations', 'graph-lane-label');
    lane.style.left = `${PADDING}px`;
    lane.style.top = `${layout.animationTop - 28}px`;
    nodeLayer.append(lane);
  }

  const allItems = [...state.graph.nodes, ...state.graph.timeline];
  for (const item of allItems) {
    const position = layout.positions.get(item.id);
    if (!position) continue;
    nodeLayer.append(addCard(state, item, position, state.selected, select));
  }
  addDataEdges(state, layout.positions);
  addAnimationEdges(state, layout.positions);
  for (const id of selectedEdgeEndpoints()) {
    nodeLayer.querySelector(`[data-node-id="${CSS.escape(id)}"]`)?.classList.add('is-related');
  }

  const key = JSON.stringify({ file: state.file, nodes: state.graph.nodes.map(({ id, ref }) => [id, ref]), links: state.graph.links, timeline: state.graph.timeline.map(({ id, ref, target }) => [id, ref, target]) });
  const shouldFit = key !== layoutKey;
  layoutKey = key;
  updateSurface();
  if (shouldFit) requestAnimationFrame(fitGraph);
}

export function initGraph(onFocus) {
  if (initialized) return;
  initialized = true;
  $('graphZoomIn').addEventListener('click', () => zoomAtCenter(1.25));
  $('graphZoomOut').addEventListener('click', () => zoomAtCenter(0.8));
  $('graphFit').addEventListener('click', fitGraph);
  $('graphFocus').addEventListener('click', () => onFocus());
  viewport.addEventListener('wheel', (event) => {
    if (!graphState?.graph) return;
    event.preventDefault();
    setZoom(zoom * Math.exp(-event.deltaY * 0.0015), event.clientX, event.clientY);
  }, { passive: false });
  viewport.addEventListener('keydown', (event) => {
    if (event.target !== viewport) return;
    if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      zoomAtCenter(1.25);
    } else if (event.key === '-') {
      event.preventDefault();
      zoomAtCenter(0.8);
    } else if (event.key === '0') {
      event.preventDefault();
      fitGraph();
    }
  });
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(resizeGraph).observe(viewport);
  }
}

export function graphView(state, select) {
  renderGraph(state, select);
  const graph = state?.graph;
  $('output').textContent = graph?.output ? `Output  /  ${graph.output}` : 'No output';
  $('graphEmpty').hidden = Boolean(graph?.nodes.length);
}
