import { $, el, button } from './ui.js';
import { compositionLayout, CARD_WIDTH, CARD_HEIGHT, BAR_HEIGHT } from './composition-layout.js';
import { editGroup } from './composition-editor.js';

let expanded = new Set();
const picked = new Set();
let currentLayout;
const GRID_SIZE = 15;
const MIN_ZOOM = 0.05;
const MAX_ZOOM = 2.5;

const viewport = $('graph');
const canvas = $('graphCanvas');
const edgeLayer = $('graphEdges');
const nodeLayer = $('graphNodes');
let graphState;
let selectNode;
let zoom = 1;
let fitOnResize = true;
let worldWidth = 540;
let worldHeight = 280;
let cameraX = 0;
let cameraY = 0;
let layoutKey = '';
let selectedEdgeKey = null;
let activeHighlight = null;
let showingFullGraph = false;
let highlightFile = null;
let graphChange;
let editingHighlightId = null;
let initialized = false;
let lastWidth = 0;
let lastHeight = 0;

function svgElement(name, attributes = {}) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  return node;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function openComposition(group, highlight) {
  const selection = picked.size ? [...picked] : [graphState.selected].filter(Boolean);
  editGroup(graphState, group, highlight, selection, (args, selected) => {
    picked.clear();
    activeHighlight = null;
    showingFullGraph = false;
    graphChange(args, selected);
  });
}

function selectVisibleMember() {
  const selected = currentLayout.visible.get(graphState.selected);
  if (selected && selected !== graphState.selected) selectNode(selected);
}

function toggleComposition(group, open) {
  const id = group.output.split('.')[0];
  const anchor = currentLayout.positions.get(id);
  // Keep the toggled group in view when leaving a lesson.
  if (activeHighlight) {
    let parentId = group.parentId;
    while (parentId) {
      expanded.add(parentId);
      parentId = graphState.graph.compositions.find(candidate => candidate.id === parentId).parentId;
    }
    activeHighlight = null;
    showingFullGraph = false;
  }
  if (open) expanded.delete(group.id);
  else expanded.add(group.id);
  const before = graphViewport();
  renderGraph(graphState, selectNode);
  const after = currentLayout.positions.get(id);
  if (after) {
    restoreGraph({ ...before, fitOnResize: false, selectedEdgeKey,
      centerX: before.centerX + after.x - anchor.x, centerY: before.centerY + after.y - anchor.y });
  }
  selectVisibleMember();
  nodeLayer.querySelector('[data-group-id="' + group.id + '"]')?.focus({ preventScroll: true });
}

function addGroupControls(position, controls) {
  controls.forEach(({ group, open, count }, i) => {
    const bar = el('div', null, 'composition-bar');
    bar.style.left = position.x + 'px';
    bar.style.top = position.y - BAR_HEIGHT * (controls.length - i) + 'px';
    bar.style.width = CARD_WIDTH + 'px';
    const toggle = button('', () => toggleComposition(group, open));
    toggle.append(el('span', open ? '▾' : '▸'), el('strong', group.name), el('span', String(count)));
    toggle.dataset.groupId = group.id;
    toggle.title = (open ? 'Collapse ' : 'Expand ') + group.name + ' · ' + count + ' members';
    toggle.setAttribute('aria-label', toggle.title);
    toggle.setAttribute('aria-expanded', String(open));
    const edit = button('Edit', () => openComposition(group));
    edit.setAttribute('aria-label', 'Edit composition ' + group.name);
    bar.append(toggle, edit);
    nodeLayer.append(bar);
  });
}

function updateSurface() {
  if (!viewport.clientWidth || !viewport.clientHeight) return;
  lastWidth = viewport.clientWidth;
  lastHeight = viewport.clientHeight;
  canvas.style.width = `${worldWidth}px`;
  canvas.style.height = `${worldHeight}px`;
  canvas.style.left = '0px';
  canvas.style.top = '0px';
  canvas.style.transform = `translate(${-cameraX * zoom}px, ${-cameraY * zoom}px) scale(${zoom})`;
  const gridX = ((-cameraX * zoom) % GRID_SIZE + GRID_SIZE) % GRID_SIZE;
  const gridY = ((-cameraY * zoom) % GRID_SIZE + GRID_SIZE) % GRID_SIZE;
  viewport.style.backgroundPosition = `${gridX}px ${gridY}px`;
  $('graphZoomValue').textContent = `${Math.round(zoom * 100)}%`;
}

function fitGraph() {
  if (!viewport || !worldWidth || !worldHeight || !viewport.clientWidth || !viewport.clientHeight) return;
  const availableWidth = Math.max(1, viewport.clientWidth - 2);
  const availableHeight = Math.max(1, viewport.clientHeight - 2);
  zoom = clamp(Math.min(availableWidth / worldWidth, availableHeight / worldHeight, 1.25), MIN_ZOOM, MAX_ZOOM);
  fitOnResize = true;
  cameraX = (worldWidth - viewport.clientWidth / zoom) / 2;
  cameraY = (worldHeight - viewport.clientHeight / zoom) / 2;
  updateSurface();
}

export function graphViewport() {
  return { zoom, fitOnResize, selectedEdgeKey, expanded: [...expanded], activeHighlight, showingFullGraph,
    centerX: cameraX + lastWidth / (2 * zoom),
    centerY: cameraY + lastHeight / (2 * zoom) };
}

export function restoreGraph(view) {
  if (!view || !viewport.clientWidth || !viewport.clientHeight) return;
  if (graphState?.graph && (selectedEdgeKey !== view.selectedEdgeKey ||
    activeHighlight !== view.activeHighlight || showingFullGraph !== view.showingFullGraph ||
    JSON.stringify([...expanded]) !== JSON.stringify(view.expanded))) {
    selectedEdgeKey = view.selectedEdgeKey;
    expanded = new Set(view.expanded);
    activeHighlight = view.activeHighlight;
    showingFullGraph = view.showingFullGraph;
    renderGraph(graphState, selectNode);
  }
  if (view.fitOnResize) return fitGraph();
  fitOnResize = false;
  zoom = view.zoom;
  cameraX = view.centerX - viewport.clientWidth / (2 * zoom);
  cameraY = view.centerY - viewport.clientHeight / (2 * zoom);
  updateSurface();
}

function resizeGraph() {
  restoreGraph(graphViewport());
}

function setZoom(nextZoom, clientX, clientY) {
  if (!viewport.clientWidth || !viewport.clientHeight) return;
  const rect = viewport.getBoundingClientRect();
  const pointerX = clamp(clientX - rect.left, 0, viewport.clientWidth);
  const pointerY = clamp(clientY - rect.top, 0, viewport.clientHeight);
  const worldX = cameraX + pointerX / zoom;
  const worldY = cameraY + pointerY / zoom;
  zoom = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);
  fitOnResize = false;
  cameraX = worldX - pointerX / zoom;
  cameraY = worldY - pointerY / zoom;
  updateSurface();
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
  const card = button('', event => {
    if ((event.ctrlKey || event.metaKey) && !activeHighlight) {
      if (!picked.size && currentLayout.positions.has(state.selected)) picked.add(state.selected);
      if (picked.has(item.id)) picked.delete(item.id);
      else picked.add(item.id);
      renderGraph(state, select);
      return;
    }
    if (picked.size) {
      picked.clear();
      renderGraph(state, select);
    }
    select(item.id);
  }, `graph-card ${kind}`);
  card.classList.toggle('is-picked', picked.has(item.id));
  card.style.width = `${CARD_WIDTH}px`;
  card.style.height = `${CARD_HEIGHT}px`;
  card.style.left = `${position.x}px`;
  card.style.top = `${position.y}px`;
  card.dataset.nodeId = item.id;
  card.setAttribute('aria-pressed', String(picked.size ? picked.has(item.id) : item.id === selectedId));

  const incoming = currentLayout.links.filter(edge => !edge.animation && edge.destinationId === item.id);
  const outgoing = currentLayout.links.filter(edge => !edge.animation && edge.sourceId === item.id);
  const isOutput = currentLayout.visible.get(state.graph.output?.split('.')[0]) === item.id;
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
    ...incoming.map(edge => 'in ' + (edge.to.startsWith(item.id + '.') ? edge.to.split('.')[1] : edge.to)),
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

function edgeKey(edge) {
  return `${edge.animation ? 'animation' : 'data'}|${edge.from}|${edge.to}`;
}

function bezierAt(start, end, bend, progress) {
  const inverse = 1 - progress;
  return {
    x: inverse ** 3 * start.x + 3 * inverse ** 2 * progress * (start.x + bend) +
      3 * inverse * progress ** 2 * (end.x - bend) + progress ** 3 * end.x,
    y: inverse ** 3 * start.y + 3 * inverse ** 2 * progress * start.y +
      3 * inverse * progress ** 2 * end.y + progress ** 3 * end.y,
  };
}

function bezierProgressAtX(start, end, bend, x) {
  let low = 0;
  let high = 1;
  const increasing = end.x >= start.x;
  for (let step = 0; step < 36; step++) {
    const middle = (low + high) / 2;
    const point = bezierAt(start, end, bend, middle);
    if ((point.x < x) === increasing) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

function addCompositionPlugs(edge, start, end, bend, crossings, boundaryElements) {
  for (const { boundary, port } of crossings) {
    const element = boundaryElements.get(boundary.group.id);
    const x = boundary.left + (port.side === 'right' ? boundary.width : 0);
    const progress = bezierProgressAtX(start, end, bend, x);
    const point = bezierAt(start, end, bend, progress);
    const plug = el('span', null, `composition-plug ${port.direction} ${edge.animation ? 'animation' : 'data'}`);
    plug.style.left = `${x - boundary.left}px`;
    plug.style.top = `${point.y - boundary.top}px`;
    plug.title = `${port.direction === 'input' ? 'Composition input' : 'Composition output'} · ${port.endpoint}\n${edge.from} → ${edge.to}`;
    plug.setAttribute('role', 'img');
    plug.setAttribute('aria-label', plug.title.replace('\n', '. '));
    element?.append(plug);
  }
}

function addEdges(links, positions, boundaries, boundaryElements) {
  const outgoing = new Map();
  const incoming = new Map();
  const crossings = new Map();
  for (const boundary of boundaries) for (const port of boundary.ports ?? []) {
    if (!crossings.has(port.edge)) crossings.set(port.edge, []);
    crossings.get(port.edge).push({ boundary, port });
  }
  for (const edge of links) {
    const { sourceId, destinationId } = edge;
    if (!outgoing.has(sourceId)) outgoing.set(sourceId, []);
    if (!incoming.has(destinationId)) incoming.set(destinationId, []);
    outgoing.get(sourceId).push(edge);
    incoming.get(destinationId).push(edge);
  }

  for (const edge of links) {
    const { sourceId, destinationId } = edge;
    const source = positions.get(sourceId);
    const destination = positions.get(destinationId);
    const sourceEdges = outgoing.get(sourceId);
    const destinationEdges = incoming.get(destinationId);
    const start = edgePoint(source, sourceEdges.indexOf(edge), sourceEdges.length, 'right');
    const end = edgePoint(destination, destinationEdges.indexOf(edge), destinationEdges.length, 'left');
    const bend = Math.max(44, (end.x - start.x) * 0.48);
    const type = edge.animation ? 'animation' : 'data';
    const key = edgeKey(edge);
    const path = svgElement('path', {
      class: `graph-edge ${type}-edge${selectedEdgeKey === key ? ' is-selected' : ''}`,
      d: `M ${start.x} ${start.y} C ${start.x + bend} ${start.y}, ${end.x - bend} ${end.y}, ${end.x} ${end.y}`,
      'marker-end': `url(#graph-arrow-${type})`,
      tabindex: 0,
      role: 'button',
      'aria-pressed': String(selectedEdgeKey === key),
      'aria-label': `${edge.from} ${edge.animation ? 'animates' : 'connects to'} ${edge.to}`,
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
    addCompositionPlugs(edge, start, end, bend, crossings.get(edge) ?? [], boundaryElements);
    addPortMarker(start, `${type}-port`);
    addPortMarker(end, `${type}-port`);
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
  const edge = currentLayout.links.find(link => edgeKey(link) === selectedEdgeKey);
  return edge ? new Set([edge.sourceId, edge.destinationId]) : new Set();
}

function renderGraph(state, select) {
  graphState = state;
  selectNode = select;
  if (!state?.graph) return;
  if (highlightFile !== state.file) {
    highlightFile = state.file;
    expanded.clear();
    picked.clear();
    activeHighlight = null;
    showingFullGraph = false;
  }
  const highlights = state.graph.highlights ?? [];
  if (!highlights.some(group => group.id === activeHighlight)) activeHighlight = null;
  const picker = $('highlightPicker');
  picker.replaceChildren(new Option('None', ''), ...highlights.map(group => new Option(group.name, group.id)));
  picker.value = activeHighlight ?? '';
  picker.classList.toggle('has-highlights', highlights.length > 0);
  $('highlightEdit').disabled = !activeHighlight;
  $('highlightRemove').disabled = !activeHighlight;
  const viewButton = $('highlightView');
  viewButton.hidden = !activeHighlight;
  viewButton.textContent = showingFullGraph ? 'Focus highlight' : 'Show full graph';
  viewButton.setAttribute('aria-label', viewButton.textContent);
  viewButton.title = showingFullGraph ? 'Show only this highlight' : 'Show the complete graph structure';
  $('highlightNew').disabled = !state.graph.nodes.length && !state.graph.timeline.length;
  const activeIndex = highlights.findIndex(group => group.id === activeHighlight);
  const active = activeIndex >= 0 ? highlights[activeIndex] : null;
  if (active) picked.clear();
  const create = $('compositionNew');
  create.disabled = !state.graph.nodes.length;
  create.title = active ? 'Create composition from highlight' : 'Ctrl-click cards to select several, or choose members in the dialog';
  create.onclick = () => openComposition(null, active);
  $('highlightGuide').hidden = !active;
  if (active) {
    $('highlightStep').textContent = `Step ${activeIndex + 1} of ${highlights.length}`;
    $('highlightGuideTitle').textContent = active.name;
    $('highlightGuideDescription').textContent = active.description?.trim() || 'Add an explanation with Edit to describe what this part does.';
    $('highlightGuideMembers').textContent = active.members.join(' · ');
    $('highlightPrevious').disabled = activeIndex === 0;
    $('highlightNext').disabled = activeIndex === highlights.length - 1;
  }
  const members = new Set(active?.members ?? []);
  for (const id of expanded) if (!state.graph.compositions.some(group => group.id === id)) expanded.delete(id);
  const layout = compositionLayout(state.graph, expanded, members, active && !showingFullGraph);
  currentLayout = layout;
  for (const id of picked) if (!layout.positions.has(id)) picked.delete(id);
  create.textContent = '+ Composition' + (picked.size ? ' (' + picked.size + ')' : '');
  worldWidth = layout.width;
  worldHeight = layout.height;
  edgeLayer.setAttribute('viewBox', `0 0 ${worldWidth} ${worldHeight}`);
  edgeLayer.setAttribute('width', String(worldWidth));
  edgeLayer.setAttribute('height', String(worldHeight));
  edgeLayer.classList.remove('has-active-edge');
  if (selectedEdgeKey && !layout.links.some(edge => edgeKey(edge) === selectedEdgeKey)) selectedEdgeKey = null;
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

  const boundaryElements = new Map();
  for (const { group, left, top, width, height } of layout.boundaries) {
    const boundary = el('div', null, 'composition-boundary');
    boundary.dataset.composition = group.id;
    Object.assign(boundary.style, { left: left + 'px', top: top + 'px', width: width + 'px', height: height + 'px' });
    nodeLayer.append(boundary);
    boundaryElements.set(group.id, boundary);
  }
  const allItems = [...state.graph.nodes, ...state.graph.timeline];
  for (const item of allItems) {
    const position = layout.positions.get(item.id);
    if (!position) continue;
    const card = addCard(state, item, position, state.selected, select);
    if (active) {
      card.classList.add(members.has(item.id) ? 'is-highlighted' : 'is-dimmed');
      if (members.has(item.id)) card.setAttribute('aria-label', `${card.getAttribute('aria-label')} Member of ${active.name}.`);
    }
    nodeLayer.append(card);
    addGroupControls(position, layout.bars.get(item.id));
  }
  addEdges(layout.links, layout.positions, layout.boundaries, boundaryElements);
  if (active) for (const edge of edgeLayer.querySelectorAll('.graph-edge')) {
    const [, source, destination] = edge.dataset.edgeKey.split('|');
    const sourceId = source.split('.')[0];
    const destinationId = destination.split('.')[0];
    edge.classList.add(members.has(sourceId) && members.has(destinationId) ? 'is-highlighted' : 'is-dimmed');
  }

  for (const id of selectedEdgeEndpoints()) {
    nodeLayer.querySelector(`[data-node-id="${CSS.escape(id)}"]`)?.classList.add('is-related');
  }

  const key = JSON.stringify({ file: state.file, compositions: state.graph.compositions, nodes: state.graph.nodes.map(({ id, ref }) => [id, ref]), links: state.graph.links, timeline: state.graph.timeline.map(({ id, ref, target }) => [id, ref, target]) });
  const viewKey = `${activeHighlight ?? ''}:${active?.members.join(',') ?? ''}|${showingFullGraph}`;
  const shouldFit = key !== layoutKey || viewKey !== lastViewKey;
  layoutKey = key;
  lastViewKey = viewKey;
  updateSurface();
  if (shouldFit) fitGraph();
}

let lastViewKey = '';

function openHighlightEditor(group) {
  editingHighlightId = group?.id ?? null;
  $('highlightDialogTitle').textContent = group ? 'Edit graph highlight' : 'New graph highlight';
  $('highlightName').value = group?.name ?? '';
  $('highlightDescription').value = group?.description ?? '';
  $('highlightError').hidden = true;
  const members = $('highlightMembers');
  members.replaceChildren();
  for (const item of [...graphState.graph.nodes, ...graphState.graph.timeline]) {
    const label = el('label');
    const check = el('input');
    check.type = 'checkbox';
    check.value = item.id;
    check.checked = group?.members.includes(item.id) ?? item.id === graphState.selected;
    label.append(check, el('span', `${item.id} (${item.ref})`));
    members.append(label);
  }
  $('highlightDialog').showModal();
  $('highlightName').focus();
}

export function initGraph(onFocus) {
  if (initialized) return;
  initialized = true;
  $('graphZoomIn').addEventListener('click', () => zoomAtCenter(1.25));
  $('graphZoomOut').addEventListener('click', () => zoomAtCenter(0.8));
  $('graphFit').addEventListener('click', fitGraph);
  $('graphFocus').addEventListener('click', () => onFocus?.());
  $('highlightPicker').addEventListener('change', event => {
    activeHighlight = event.target.value || null;
    showingFullGraph = false;
    renderGraph(graphState, selectNode);
    if (!activeHighlight) selectVisibleMember();
  });
  $('highlightView').addEventListener('click', () => {
    if (!activeHighlight) return;
    showingFullGraph = !showingFullGraph;
    renderGraph(graphState, selectNode);
  });
  const navigateHighlight = direction => {
    const highlights = graphState?.graph?.highlights ?? [];
    const index = highlights.findIndex(group => group.id === activeHighlight);
    const next = highlights[index + direction];
    if (!next) return;
    activeHighlight = next.id;
    showingFullGraph = false;
    renderGraph(graphState, selectNode);
  };
  $('highlightPrevious').addEventListener('click', () => navigateHighlight(-1));
  $('highlightNext').addEventListener('click', () => navigateHighlight(1));
  $('highlightNew').addEventListener('click', () => {
    openHighlightEditor(null);
  });
  $('highlightEdit').addEventListener('click', () => {
    const group = graphState.graph.highlights.find(item => item.id === activeHighlight);
    if (group) openHighlightEditor(group);
  });
  $('highlightCancel').addEventListener('click', () => $('highlightDialog').close());
  $('highlightForm').addEventListener('submit', event => {
    event.preventDefault();
    const members = [...$('highlightMembers').querySelectorAll('input:checked')].map(input => input.value);
    const name = $('highlightName').value.trim();
    const error = !name ? 'Enter a highlight name.' : !members.length ? 'Choose at least one member.' : '';
    $('highlightError').textContent = error;
    $('highlightError').hidden = !error;
    if (error) return;
    const description = $('highlightDescription').value;
    const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'highlight';
    const prefix = /^[a-z]/.test(base) ? base : `highlight-${base}`;
    let id = editingHighlightId ?? prefix;
    if (!editingHighlightId) for (let index = 2;
      graphState.graph.highlights?.some(group => group.id === id); index++) id = `${prefix}-${index}`;
    activeHighlight = id;
    showingFullGraph = false;
    $('highlightDialog').close();
    graphChange?.([editingHighlightId ? 'highlight-update' : 'highlight-create',
      id, name, description, ...members], graphState.selected);
  });
  $('highlightRemove').addEventListener('click', () => {
    if (!activeHighlight) return;
    graphChange?.(['highlight-remove', activeHighlight], graphState.selected);
  });
  viewport.addEventListener('wheel', (event) => {
    if (!graphState?.graph) return;
    event.preventDefault();
    setZoom(zoom * Math.exp(-event.deltaY * 0.0015), event.clientX, event.clientY);
  }, { passive: false });
  let pan = null;
  viewport.addEventListener('pointerdown', event => {
    if (!graphState?.graph || event.button !== 0 || event.target.closest?.('button, input, select, textarea, .graph-card, .graph-edge, .composition-plug')) return;
    pan = { pointerId: event.pointerId, x: event.clientX, y: event.clientY,
      cameraX, cameraY, moved: false };
    viewport.setPointerCapture(event.pointerId);
    viewport.classList.add('is-panning');
  });
  viewport.addEventListener('pointermove', event => {
    if (!pan || event.pointerId !== pan.pointerId) return;
    const dx = event.clientX - pan.x;
    const dy = event.clientY - pan.y;
    if (Math.abs(dx) + Math.abs(dy) > 2) pan.moved = true;
    if (pan.moved) {
      fitOnResize = false;
      event.preventDefault();
      cameraX = pan.cameraX - dx / zoom;
      cameraY = pan.cameraY - dy / zoom;
      updateSurface();
    }
  });
  const finishPan = event => {
    if (!pan || event.pointerId !== pan.pointerId) return;
    if (viewport.hasPointerCapture(event.pointerId)) viewport.releasePointerCapture(event.pointerId);
    pan = null;
    viewport.classList.remove('is-panning');
  };
  viewport.addEventListener('pointerup', finishPan);
  viewport.addEventListener('pointercancel', finishPan);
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

export function graphView(state, select, change) {
  graphChange = change;
  renderGraph(state, select);
  const graph = state?.graph;
  $('output').textContent = graph?.output ? `Output  /  ${graph.output}` : 'No output';
  $('graphEmpty').hidden = Boolean(graph?.nodes.length);
}
