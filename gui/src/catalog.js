import { $, el, button, items } from './ui.js';
import { matches } from './runtime/search.js';
import { absolute, targetIssue } from './runtime/motion.js';

function blocked(state, motion, node) {
  if (motion.kind !== 'animation' || !node) return '';
  const issue = targetIssue(motion, state.defs.get(node.ref));
  if (issue) return issue;
  for (const { key } of motion.tracks) {
    const path = node.id + '.' + key;
    const link = state.graph.links.find(edge => edge.to === path);
    if (link) return path + ' is connected to ' + link.from;
    const writer = state.graph.timeline.find(clip => clip.target === node.id &&
      state.defs.get(clip.ref).tracks.some(track => track.key === key && (
        track.mode === 'linear-hold' || absolute(track.mode) || motion.id.startsWith('ANM-opacity'))));
    if (writer) return writer.id + ' already writes ' + path + '. Edit or remove that clip first.';
  }
  if (motion.id === 'ANM-opacity-envelope' && !node.props.opacity) return 'Set a visible peak opacity first.';
  const group = state.graph.compositions.find(group => group.members.includes(node.id));
  const { frames } = group?.settings ?? state.graph.settings;
  if (frames < motion.properties.duration.min ||
    (motion.id === 'ANM-opacity' && frames === 1)) return 'A fade needs at least two frames.';
  return '';
}

export function catalog(state, change) {
  const list = $('catalog');
  list.replaceChildren();
  const query = $('search').value.trim().toLowerCase();
  const selected = state.graph?.nodes.find(n => n.id === state.selected);
  const scope = state.graph?.nodes.find(n => n.id === state.openCompositionId);
  if (scope) list.append(el('p', 'Adding to ' + scope.props.name));
  if (state.suggestionError && !query) {
    const warning = el('p', 'Suggestions unavailable. Reload the scene to retry.');
    warning.title = state.suggestionError;
    list.append(warning);
  }
  if (state.suggestions?.length && !query && !scope) {
    list.append(el('h3', 'Known patterns'));
    for (const suggestion of state.suggestions) {
      const evidence = suggestion.evidence.map(item => `${item.id} (${item.ref})`).join(', ');
      const text = `${suggestion.name}: ${suggestion.next}`;
      const item = suggestion.action ? button(text, () => change(suggestion.action,
        ['add','animate'].includes(suggestion.action[0]) ? suggestion.action[1] : state.selected), 'entry pattern') :
        el('div', text, 'entry pattern');
      item.append(el('small', `Matched ${evidence}. ${suggestion.description}`));
      list.append(item);
    }
  }
  for (const kind of ['element','node','animation']) {
    const entries = state.entries.filter(e => e.kind === kind && matches(e, query));
    if (!entries.length) continue;
    list.append(el('h3', kind + 's'));
    for (const entry of entries) {
      const title = entry.id.split('-').slice(1).join(' ');
      const attach = (...options) => {
        const used = items(state).map(i => i.id);
        const prefix = title.replaceAll(' ', '-');
        let id = prefix;
        for (let i = 2; used.includes(id); i++) id = prefix + '-' + i;
        const args = kind === 'animation' ? ['animate',id,entry.id,state.selected] : ['add',id,entry.id];
        if (entry.properties.file?.type === 'asset') {
          const path = window.prompt(entry.properties.file.help, entry.implementation === 'videoSource' ? 'assets/shot.mp4' : '');
          if (!path) return;
          args.push('file=' + path);
        }
        if (kind !== 'animation' && state.openCompositionId) args.push('inside=' + state.openCompositionId);
        change([...args, ...options], id);
      };
      const needsTarget = kind === 'animation' && !selected;
      const issue = blocked(state, entry, selected);
      if (entry.id === 'ANM-opacity' && selected && !issue) {
        const base = selected.props.opacity;
        for (const end of [1, 0]) {
          if (base === end) continue;
          const fade = button(end ? 'Fade in' : 'Fade out',
            () => attach('dOpacity=' + (end - base)), 'entry animation');
          fade.title = entry.id + ' • ' + entry.limits;
          fade.append(el('small', 'Opacity ' + base + ' → ' + end + ', then hold'));
          list.append(fade);
        }
        continue;
      }
      const add = button(title, () => attach(), 'entry ' + kind);
      add.append(el('small', issue || entry.description));
      add.disabled = !state.graph || needsTarget || !!issue;
      add.title = entry.id + ' • ' + (needsTarget ? 'Select a target node to attach motion' : issue || entry.limits);
      list.append(add);
    }
  }
  if (list.childElementCount === (scope ? 1 : 0)) list.append(el('p','No matches'));
}
