import { $ } from './ui.js';
import { graphViewport, restoreGraph } from './graph.js';
import { previewView, restorePreview } from './preview.js';
import { showTab } from './navigation.js';

const panes = ['inspector', 'library', 'project'];

// The two webviews have separate DOMs. Transfer drafts without submitting them.
export function snapshot(id) {
  if (id === 'viewer') return { ...previewView(), scroll: $('clips').scrollTop };
  if (id === 'network') return graphViewport();
  return {
    tab: panes.find(p => !$(p).hidden),
    search: $('search').value,
    fields: [...$('sidebar').querySelectorAll('form [name]')].map(field => field.value),
    open: [...$('sidebar').querySelectorAll('details')].map(details => details.open),
    scroll: panes.map(p => $(p).scrollTop),
  };
}

export function restore(id, view) {
  if (!view) return;
  if (id === 'network') return restoreGraph(view);
  if (id === 'viewer') {
    restorePreview(view);
    $('clips').scrollTop = view.scroll;
    return;
  }
  showTab(view.tab);
  $('search').value = view.search;
  $('search').oninput();
  $('sidebar').querySelectorAll('form [name]').forEach((field, i) => {
    if (view.fields[i] != null) field.value = view.fields[i];
  });
  $('project').querySelector('form')?.oninput();
  $('sidebar').querySelectorAll('details').forEach((d, i) => { d.open = view.open[i]; });
  panes.forEach((p, i) => { $(p).scrollTop = view.scroll[i]; });
}
