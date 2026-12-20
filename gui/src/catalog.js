import { $, el, button, items } from './ui.js';
import { matches } from './runtime/search.js';
import { targetIssue } from './runtime/motion.js';

export function catalog(state, change) {
  const list = $('catalog');
  list.replaceChildren();
  const query = $('search').value.trim().toLowerCase();
  const selected = state.graph?.nodes.find(n => n.id === state.selected);
  for (const kind of ['element','node','animation']) {
    const entries = state.entries.filter(e => e.kind === kind && matches(e, query));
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
        if (entry.properties.file?.type === 'asset') {
          const path = window.prompt(entry.properties.file.help);
          if (!path) return;
          args.push('file=' + path);
        }
        change(args, id);
      }, 'entry ' + kind);
      const needsTarget = kind === 'animation' && !selected;
      const issue = kind === 'animation' && selected && targetIssue(entry, state.defs.get(selected.ref));
      add.append(el('small', issue || entry.description));
      add.disabled = !state.graph || needsTarget || !!issue;
      add.title = entry.id + ' • ' + (needsTarget ? 'Select a target node to attach motion' : issue || entry.limits);
      list.append(add);
    }
  }
  if (!list.childElementCount) list.append(el('p','No matches'));
}
