import { $, el, button, items } from './ui.js';

export function catalog(state, change) {
  const list = $('catalog');
  list.replaceChildren();
  const query = $('search').value.trim().toLowerCase();
  for (const kind of ['element','node','animation']) {
    const entries = state.entries.filter(e => e.kind === kind &&
      (e.description + ' ' + e.id).toLowerCase().includes(query));
    if (!entries.length) continue;
    list.append(el('h3', kind + 's'));
    for (const entry of entries) {
      const title = entry.id.split('-').slice(1).join(' ');
      const add = button(title, () => {
        const used = items(state).map(i => i.id);
        const prefix = title.replaceAll(' ', '-');
        let id = prefix;
        for (let i = 2; used.includes(id); i++) id = prefix + '-' + i;
        const args = kind === 'animation' ? ['animate',id,entry.id,state.selected] : ['add',id,entry.id];
        if (entry.implementation === 'image') {
          const path = window.prompt('PNG or JPEG path relative to the graph');
          if (!path) return;
          args.push('file=' + path);
        }
        change(args, id);
      }, 'entry ' + kind);
      add.append(el('small', entry.description));
      add.disabled = !state.graph || (kind === 'animation' &&
        !state.graph.nodes.some(n => n.id === state.selected));
      add.title = entry.id + ' • ' + (kind === 'animation' ? 'Select a target node to attach motion' : entry.limits);
      list.append(add);
    }
  }
  if (!list.childElementCount) list.append(el('p','No matches'));
}
