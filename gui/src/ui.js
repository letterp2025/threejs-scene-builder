export const $ = id => document.getElementById(id);
export function el(tag, text, className) {
  const e = document.createElement(tag);
  if (text != null) e.textContent = text;
  if (className) e.className = className;
  return e;
}
export function button(text, action, className) {
  const b = el('button', text, className);
  b.type = 'button';
  b.onclick = action;
  return b;
}
export function items(state) {
  return [...state.graph.nodes, ...state.graph.timeline];
}
