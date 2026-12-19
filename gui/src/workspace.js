import { $, button, el } from './ui.js';
import { defaults, edges, layout, move, names, panels, readLayout } from './layout.js';

const root = document.querySelector('main');
const key = 'scene-builder.workspace.v1';
const place = (element, { x, y, width, height }) => Object.assign(element.style, {
  left: x + 'px', top: y + 'px', width: width + 'px', height: height + 'px',
});

function menu(trigger, fill) {
  const popup = el('div', null, 'workspace-menu');
  popup.popover = 'auto';
  popup.role = 'menu';
  document.body.append(popup);
  trigger.setAttribute('aria-haspopup', 'menu');
  trigger.popoverTargetElement = popup;
  popup.onbeforetoggle = event => {
    if (event.newState !== 'open') return;
    popup.replaceChildren();
    const rect = trigger.getBoundingClientRect();
    popup.style.left = Math.max(4, Math.min(rect.left, innerWidth - 216)) + 'px';
    popup.style.top = rect.bottom + 3 + 'px';
    popup.style.maxHeight = innerHeight - rect.bottom - 8 + 'px';
    fill((label, action, disabled) => {
      const option = button(label, () => {
        popup.hidePopover();
        trigger.focus();
        action();
      });
      option.role = 'menuitem';
      option.disabled = !!disabled;
      popup.append(option);
    });
  };
  popup.ontoggle = event => {
    if (event.newState === 'open') popup.querySelector('button:enabled')?.focus({ preventScroll: true });
  };
  popup.onkeydown = event => {
    const options = [...popup.querySelectorAll('button:enabled')];
    const i = options.indexOf(document.activeElement);
    const next = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: options.length - 1 }[event.key];
    if (next == null || !options.length) return;
    event.preventDefault();
    options[(next + options.length) % options.length].focus();
  };
}

export function solo(id, dock) {
  document.body.classList.add('solo');
  for (const panel of panels) $(panel).hidden = panel !== id;
  const back = button('Dock back', dock, 'dock-back');
  $(id).firstElementChild.append(back);
}

export function workspace(action) {
  let raw;
  try { raw = localStorage.getItem(key); } catch { /* session only */ }
  const saved = readLayout(raw, root.clientWidth);
  let tree = saved.tree;
  let bounds = saved.bounds;
  const floating = new Set();
  const bars = new Map();
  let focus;
  let cancel;
  const hint = el('div', '', 'drop-hint');
  hint.hidden = true;
  root.append(hint);

  function save() {
    try {
      localStorage.setItem(key, JSON.stringify({ version: 1, tree, floating: [...floating], bounds }));
    } catch { $('status').textContent = 'Layout is available for this session only.'; }
  }

  function measure(candidate = tree) {
    return layout(candidate, root.clientWidth, root.clientHeight,
      focus ? panels.filter(id => id !== focus) : [...floating]);
  }

  function render() {
    const result = measure();
    if (!result) return;
    const { rects, dividers } = result;
    for (const id of panels) {
      $(id).hidden = !rects[id];
      if (rects[id]) place($(id), rects[id]);
      $(id).querySelector('.grip').hidden = !!focus;
    }
    for (const [node, bar] of bars) {
      if (!dividers.some(d => d.node === node)) {
        bar.remove();
        bars.delete(node);
      }
    }
    for (const d of dividers) {
      const { node, rect, min, max, value, ids } = d;
      if (!bars.has(node)) bars.set(node, separator(node));
      const bar = bars.get(node);
      bar.info = d;
      place(bar, rect);
      bar.setAttribute('aria-label', 'Resize ' + ids.map(id => names[id]).join(' and '));
      bar.setAttribute('aria-controls', ids.join(' '));
      for (const [name, number] of Object.entries({ min, max, now: value }))
        bar.setAttribute('aria-value' + name, number);
    }
  }

  function gesture(event, update, finish) {
    if (event.button !== 0 || cancel) return;
    const handle = event.currentTarget;
    const pointer = event.pointerId;
    handle.setPointerCapture(pointer);
    handle.classList.add('dragging');
    function end(commit) {
      handle.onpointermove = handle.onpointerup = handle.onlostpointercapture = null;
      handle.classList.remove('dragging');
      handle.releasePointerCapture(pointer);
      cancel = null;
      finish(commit);
    }
    cancel = () => end(false);
    handle.onpointermove = e => { if (e.pointerId === pointer) update(e); };
    handle.onpointerup = e => { if (e.pointerId === pointer) end(true); };
    handle.onlostpointercapture = cancel;
  }

  function separator(node) {
    const vertical = node.axis === 'x';
    const bar = el('div', null, 'splitter ' + node.axis);
    bar.tabIndex = 0;
    bar.role = 'separator';
    bar.setAttribute('aria-orientation', vertical ? 'vertical' : 'horizontal');
    bar.title = 'Drag or use arrow keys to resize. Double-click to reset.';
    function adjust(px) {
      const { min, max, span } = bar.info;
      node.ratio = Math.min(max, Math.max(min, px)) / span;
      render();
    }
    bar.onpointerdown = event => {
      const original = node.ratio;
      const value = bar.info.value;
      const prop = vertical ? 'clientX' : 'clientY';
      gesture(event, e => adjust(value + e[prop] - event[prop]), commit => {
        if (commit) save();
        else { node.ratio = original; render(); }
      });
    };
    bar.ondblclick = () => { node.ratio = node.initial; render(); save(); };
    bar.onkeydown = event => {
      const delta = (vertical ? { ArrowLeft: -1, ArrowRight: 1 } : { ArrowUp: -1, ArrowDown: 1 })[event.key];
      if (!delta) return;
      event.preventDefault();
      adjust(bar.info.value + delta * (event.shiftKey ? 40 : 10));
      save();
    };
    root.append(bar);
    return bar;
  }

  function apply(candidate) {
    if (!candidate || !measure(candidate)) return;
    tree = candidate;
    render();
    save();
  }

  function grip(id) {
    const handle = button('', null, 'grip');
    handle.title = 'Drag to move ' + names[id] + ' or click for panel options';
    handle.setAttribute('aria-label', names[id] + ' panel options');
    $(id).firstElementChild.prepend(handle);
    menu(handle, add => {
      const others = panels.filter(p => p !== id && !floating.has(p));
      add('Detach ' + names[id], () => action('detach', id), !others.length);
      for (const target of others) {
        for (const edge of edges) {
          const candidate = move(tree, id, target, edge);
          const word = { left: 'Left of', right: 'Right of', top: 'Above', bottom: 'Below' }[edge];
          add(word + ' ' + names[target], () => apply(candidate), !measure(candidate));
        }
      }
    });
    let dragged = false;
    handle.onclick = event => { if (dragged && event.detail) event.preventDefault(); };
    handle.onpointerdown = event => {
      dragged = false;
      let candidate;
      gesture(event, e => {
        if (!dragged && Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) < 5) return;
        dragged = true;
        hint.hidden = true;
        candidate = null;
        const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('main > section, main > aside');
        if (!target || target.id === id) return;
        const box = target.getBoundingClientRect();
        const x = (e.clientX - box.left) / box.width;
        const y = (e.clientY - box.top) / box.height;
        const distances = [x, 1 - x, y, 1 - y];
        const closest = Math.min(...distances);
        if (closest > 0.35) return;
        const edge = edges[distances.indexOf(closest)];
        const next = move(tree, id, target.id, edge);
        const destination = measure(next)?.rects[id];
        if (!destination) return;
        candidate = next;
        place(hint, destination);
        hint.textContent = names[id];
        hint.hidden = false;
      }, commit => {
        hint.hidden = true;
        if (commit) apply(candidate);
      });
    };
  }

  for (const id of panels) grip(id);
  menu($('view'), add => {
    add('Reset layout', () => action('reset'));
    for (const id of panels) {
      if (floating.has(id)) add('Dock ' + names[id], () => action('dock', id));
      else add('Detach ' + names[id], () => action('detach', id), floating.size === panels.length - 1);
    }
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && cancel) {
      event.preventDefault();
      cancel();
    }
  }, true);
  new ResizeObserver(render).observe(root);
  render();
  return {
    restore: saved.floating,
    bounds: id => bounds[id],
    setBounds(id, rect) { bounds[id] = rect; save(); },
    focus(id) { focus = id; render(); },
    float(id, enabled) {
      if (enabled) floating.add(id);
      else floating.delete(id);
      render();
      save();
    },
    reset() { bounds = {}; apply(defaults(root.clientWidth)); },
  };
}
