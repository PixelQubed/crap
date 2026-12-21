// A small JSON Schema (2020-12) interpreter covering the keywords CRAP's schemas use:
// type, enum, const, pattern, minLength, maxLength, required, properties, items,
// additionalProperties: false, allOf, if/then. Unsupported keywords are rejected,
// so a schema change never passes silently through a validator that ignores it.

const SUPPORTED = new Set(['$schema', '$id', 'title', 'description', 'type', 'enum', 'const', 'pattern', 'minLength',
  'maxLength', 'required', 'properties', 'items', 'additionalProperties', 'allOf', 'if', 'then']);

export function assertSupported(schema, path = '#') {
  if (typeof schema !== 'object' || schema === null) return;
  for (const k of Object.keys(schema)) if (!SUPPORTED.has(k)) throw new Error(`unsupported schema keyword "${k}" at ${path}`);
  for (const [k, v] of Object.entries(schema.properties ?? {})) assertSupported(v, `${path}/properties/${k}`);
  if (schema.items) assertSupported(schema.items, `${path}/items`);
  (schema.allOf ?? []).forEach((s, i) => assertSupported(s, `${path}/allOf/${i}`));
  if (schema.if) assertSupported(schema.if, `${path}/if`);
  if (schema.then) assertSupported(schema.then, `${path}/then`);
}

const typeOf = (v) => (Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v);

/** Returns a list of { path, message } for every violation. */
export function validate(schema, value, path = '') {
  const errors = [];
  const at = (p, message) => errors.push({ path: p || '(record)', message });
  if (schema.type && typeOf(value) !== schema.type) { at(path, `must be ${schema.type}`); return errors; }
  if (schema.const !== undefined && value !== schema.const) at(path, `must be "${schema.const}"`);
  if (schema.enum && !schema.enum.includes(value)) at(path, `must be one of: ${schema.enum.join(', ')}`);
  if (typeof value === 'string') {
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) at(path, `"${value}" does not match ${schema.pattern}`);
    // JSON Schema counts a string's length in code points, so an emoji is one character, not two.
    const length = [...value].length;
    if (schema.minLength !== undefined && length < schema.minLength) at(path, `must be at least ${schema.minLength} characters`);
    if (schema.maxLength !== undefined && length > schema.maxLength) at(path, `must be at most ${schema.maxLength} characters`);
  }
  if (Array.isArray(value) && schema.items) value.forEach((v, i) => errors.push(...validate(schema.items, v, `${path}[${i}]`)));
  if (typeOf(value) === 'object') {
    for (const k of schema.required ?? []) if (!(k in value)) at(path ? `${path}.${k}` : k, 'is required');
    for (const [k, v] of Object.entries(value)) {
      const sub = schema.properties?.[k];
      if (sub) errors.push(...validate(sub, v, path ? `${path}.${k}` : k));
      else if (schema.additionalProperties === false) at(path ? `${path}.${k}` : k, 'is not a recognised field');
    }
  }
  for (const s of schema.allOf ?? []) errors.push(...validate(s, value, path));
  if (schema.if && validate(schema.if, value, path).length === 0 && schema.then) errors.push(...validate(schema.then, value, path));
  return errors;
}
