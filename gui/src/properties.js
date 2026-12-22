import { el } from './ui.js';

export function propertyForm(values, schema, save) {
  const form = el('form');
  const groups = new Map([['Core', form]]);
  const conditions = [];
  for (const group of ['Advanced', 'Expert']) {
    const section = el('details');
    section.append(el('summary', group));
    groups.set(group, section);
  }
  for (const [key, spec] of Object.entries(schema)) {
    const value = values[key];
    const row = el('label', spec.label ?? key);
    const input = el(spec.multiline ? 'textarea' : spec.type === 'enum' ? 'select' : 'input');
    input.name = key;
    if (spec.type === 'enum') {
      for (const choice of spec.choices) {
        const title = choice === 'srgb' ? 'sRGB' : choice.replaceAll('-', ' ').replace(/\b\w/g, c => c.toUpperCase());
        input.append(new Option(title, choice));
      }
    } else {
      if (spec.multiline) input.rows = 3;
      else input.type = spec.type === 'color' ? 'color' : typeof value === 'number' ? 'number' : 'text';
      if (spec.maxLength) input.maxLength = spec.maxLength;
    }
    if (input.type === 'number') {
      input.step = spec.type === 'integer' ? '1' : 'any';
      if (spec.min != null) input.min = spec.min;
      if (spec.max != null) input.max = spec.max;
    }
    input.required = !spec.optional;
    input.value = value;
    row.title = spec.help ? spec.help + ' (' + spec.unit + ')' : spec.label;
    row.append(input);
    if (spec.when) conditions.push(() => {
      row.hidden = !Object.entries(spec.when).every(([field, choices]) => choices.includes(form.elements[field].value));
      input.disabled = row.hidden;
    });
    groups.get(spec.group ?? 'Core').append(row);
  }
  for (const section of groups.values()) {
    if (section !== form && section.childElementCount > 1) form.append(section);
  }
  form.append(el('button', 'Save changes', 'primary'));
  const refresh = () => conditions.forEach(update => update());
  form.addEventListener('input', refresh);
  refresh();
  form.onsubmit = event => {
    event.preventDefault();
    save([...new FormData(form)].map(([key,v]) => key + '=' + v));
  };
  return form;
}
