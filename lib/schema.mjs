// A small JSON Schema (2020-12) interpreter covering the keywords CRAP's schemas use:
// type, enum, const, pattern, format: "date", minLength, maxLength, required, properties, items,
// additionalProperties: false, propertyNames, allOf, if/then. Unsupported keywords are rejected,
// so a schema change never passes silently through a validator that ignores it. "format" is asserted, not only noted.

const SUPPORTED = new Set(['$schema', '$id', 'title', 'description', 'type', 'enum', 'const', 'pattern', 'format', 'minLength',
  'maxLength', 'required', 'properties', 'items', 'additionalProperties', 'propertyNames', 'allOf', 'if', 'then']);
const FORMATS = new Set(['date']);

export function assertSupported(schema, path = '#') {
  if (typeof schema !== 'object' || schema === null) return;
  for (const k of Object.keys(schema)) if (!SUPPORTED.has(k)) throw new Error(`unsupported schema keyword "${k}" at ${path}`);
  if ('format' in schema && !FORMATS.has(schema.format)) throw new Error(`unsupported format "${schema.format}" at ${path}`);
  if ('additionalProperties' in schema && schema.additionalProperties !== false) throw new Error(`additionalProperties must be false at ${path}`);
  for (const [k, v] of Object.entries(schema.properties ?? {})) assertSupported(v, `${path}/properties/${k}`);
  if (schema.items) assertSupported(schema.items, `${path}/items`);
  if (schema.propertyNames) assertSupported(schema.propertyNames, `${path}/propertyNames`);
  (schema.allOf ?? []).forEach((s, i) => assertSupported(s, `${path}/allOf/${i}`));
  if (schema.if) assertSupported(schema.if, `${path}/if`);
  if (schema.then) assertSupported(schema.then, `${path}/then`);
}

const typeOf = (v) => (Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v);

/** Whether `s` is a full-date of RFC 3339, YYYY-MM-DD, that exists in the Gregorian calendar. */
export function isCalendarDate(s) {
  const m = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mo - 1];
  return days !== undefined && d >= 1 && d <= days;
}

/** Returns a list of { path, message } for every violation; `scope` is true on a field that is not allowed at all. */
export function validate(schema, value, path = '') {
  const errors = [];
  const at = (p, message, scope) => errors.push(scope ? { path: p || '(record)', message, scope } : { path: p || '(record)', message });
  if (schema.type && typeOf(value) !== schema.type) { at(path, `must be ${schema.type}`); return errors; }
  if (schema.const !== undefined && value !== schema.const) at(path, `must be "${schema.const}"`);
  if (schema.enum && !schema.enum.includes(value)) at(path, `must be one of: ${schema.enum.join(', ')}`);
  if (typeof value === 'string') {
    // Patterns are ECMA-262 regular expressions with Unicode semantics, as JSON Schema defines them.
    const unmatched = schema.pattern && !new RegExp(schema.pattern, 'u').test(value);
    if (unmatched) at(path, `"${value}" does not match ${schema.pattern}`);
    else if (schema.format === 'date' && !isCalendarDate(value)) at(path, `"${value}" is not a date in the calendar, as YYYY-MM-DD`);
    // JSON Schema counts a string's length in code points, so an emoji is one character, not two.
    const length = [...value].length;
    if (schema.minLength !== undefined && length < schema.minLength) at(path, `must be at least ${schema.minLength} characters`);
    if (schema.maxLength !== undefined && length > schema.maxLength) at(path, `must be at most ${schema.maxLength} characters`);
  }
  if (Array.isArray(value) && schema.items) value.forEach((v, i) => errors.push(...validate(schema.items, v, `${path}[${i}]`)));
  if (typeOf(value) === 'object') {
    for (const k of schema.required ?? []) if (!Object.hasOwn(value, k)) at(path ? `${path}.${k}` : k, 'is required');
    for (const [k, v] of Object.entries(value)) {
      const sub = Object.hasOwn(schema.properties ?? {}, k) ? schema.properties[k] : undefined;
      if (sub) errors.push(...validate(sub, v, path ? `${path}.${k}` : k));
      else if (schema.additionalProperties === false) at(path ? `${path}.${k}` : k, 'is not a recognised field', true);
    }
    // A key outside propertyNames is named with the schema's title, such as "decision records".
    if (schema.propertyNames) for (const k of Object.keys(value))
      if (validate(schema.propertyNames, k).length) at(path ? `${path}.${k}` : k, `is not a field of ${schema.title ?? 'this object'}`, true);
  }
  for (const s of schema.allOf ?? []) errors.push(...validate(s, value, path));
  if (schema.if && validate(schema.if, value, path).length === 0 && schema.then) errors.push(...validate(schema.then, value, path));
  return errors;
}
