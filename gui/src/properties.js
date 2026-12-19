import { el } from './ui.js';

export function propertyForm(values, schema, save) {
  const form = el('form');
  for (const [key, value] of Object.entries(values)) {
    const spec = schema[key];
    const row = el('label', spec.label ?? key);
    const input = el('input');
    input.name = key;
    input.type = spec.type === 'color' ? 'color' : typeof value === 'number' ? 'number' : 'text';
    if (input.type === 'number') {
      input.step = spec.type === 'integer' ? '1' : 'any';
      if (spec.min != null) input.min = spec.min;
      if (spec.max != null) input.max = spec.max;
    }
    input.required = true;
    input.value = value;
    row.title = spec.help ? spec.help + ' (' + spec.unit + ')' : spec.label;
    row.append(input);
    form.append(row);
  }
  form.append(el('button', 'Save changes', 'primary'));
  form.onsubmit = event => {
    event.preventDefault();
    save([...new FormData(form)].map(([key,v]) => key + '=' + v));
  };
  return form;
}
