// Shared by the desktop Library and the CLI. Match both "soft-light" and "Soft Light".
function normalize(text) {
  return text.toLowerCase().replaceAll('-', ' ').trim();
}

export function matches(entry, query) {
  const term = normalize(query);
  if (!term) return true;
  const fields = [entry.id, entry.description, ...Object.keys(entry.inputs ?? {})];
  for (const [name, spec] of Object.entries(entry.properties)) {
    fields.push(name, spec.label, ...(spec.choices ?? []));
  }
  return fields.some(field => normalize(field).includes(term));
}
