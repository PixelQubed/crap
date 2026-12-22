// The front-matter parser and writer of CRAP before its own grammar, kept unchanged as a fixture for
// tests/frontmatter.test.mjs, which compares what the two parsers read. Copied from lib/frontmatter.mjs at commit
// 71c517e (git show 71c517e:lib/frontmatter.mjs). Not used by the tool.

// Front matter for CRAP records: a deliberately small, strict subset of YAML.
//
//   key: value            a string (quotes optional; "..." or '...' are stripped)
//   key: [a, b]           a list of strings
//   key:                  followed by "  - item" lines: a list of strings
//
// Anything else is an error. A strict subset keeps records diffable, parseable
// without dependencies, and identical across implementations.

export class FrontMatterError extends Error {
  constructor(message, line) {
    super(line ? `line ${line}: ${message}` : message);
    this.line = line;
  }
}

const unquote = (s) => {
  const t = s.trim();
  if (t.length >= 2 && ((t[0] === '"' && t.at(-1) === '"') || (t[0] === "'" && t.at(-1) === "'"))) return t.slice(1, -1);
  return t;
};

const splitFlow = (inner) => {
  const items = [];
  let cur = '', quote = null;
  for (const ch of inner) {
    if (quote) { if (ch === quote) quote = null; cur += ch; continue; }
    if (ch === '"' || ch === "'") { quote = ch; cur += ch; continue; }
    if (ch === ',') { items.push(cur); cur = ''; continue; }
    cur += ch;
  }
  if (cur.trim() !== '' || items.length) items.push(cur);
  return items.map(unquote).filter((s) => s !== '');
};

/** Split a document into { data, body, bodyLine }. Throws FrontMatterError. */
export function parseRecord(text) {
  const src = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (!src.startsWith('---\n')) throw new FrontMatterError('a record must start with a "---" front matter block', 1);
  const end = src.indexOf('\n---', 3);
  if (end < 0) throw new FrontMatterError('front matter is not closed with "---"', 1);
  const lines = src.slice(4, end + 1).split('\n');
  if (lines.at(-1) === '') lines.pop();
  const data = {};
  let listKey = null;
  lines.forEach((raw, i) => {
    const n = i + 2;
    if (raw.trim() === '' || raw.trimStart().startsWith('#')) return;
    const item = /^\s+-\s+(.*)$/.exec(raw);
    if (item) {
      if (!listKey) throw new FrontMatterError('a list item must follow "key:"', n);
      data[listKey].push(unquote(item[1]));
      return;
    }
    const m = /^([a-z][a-z0-9_]*):(?:\s+(.*))?$/.exec(raw);
    if (!m) throw new FrontMatterError(`cannot read "${raw.trim().slice(0, 40)}"; use "key: value"`, n);
    const [, key, value = ''] = m;
    if (key in data) throw new FrontMatterError(`duplicate key "${key}"`, n);
    listKey = null;
    const v = value.trim();
    if (v === '') { data[key] = []; listKey = key; }
    else if (v.startsWith('[')) {
      if (!v.endsWith(']')) throw new FrontMatterError(`unclosed list for "${key}"`, n);
      data[key] = splitFlow(v.slice(1, -1));
    } else data[key] = unquote(v);
  });
  const after = src.slice(end + 4).replace(/^\n/, '');
  const bodyLine = src.slice(0, end + 4).split('\n').length + 1;
  return { data, body: after, bodyLine };
}

// Quoting for the writer. The parser strips one pair of matching outer quotes and has no escapes,
// so wrapping a value in quotes always gives it back exactly. Values are left bare where that reads
// back the same, and quoted where YAML readers would see something else, such as ": " or " #".
const lineBreak = /[\n\r\u2028\u2029]/;
const yamlIndicator = /^[[\]{}"'#&*!|>%@`,]|^[-?:](\s|$)|: |\s#|:$/;
const quote = (v) => (!v.includes('"') && !v.includes('\\') ? `"${v}"` : `'${v}'`);

/** A scalar value as the parser will read it back. */
export function formatScalar(value) {
  const v = String(value);
  if (lineBreak.test(v)) throw new FrontMatterError('a front-matter value cannot contain a line break');
  return v === '' || v !== v.trim() || yamlIndicator.test(v) ? quote(v) : v;
}

// An item of a [a, b] list. Inside the list a quote opens a quoted run up to the same quote, and commas
// outside quoted runs separate items, so an item is quoted with a character it does not contain.
// Returns null when the item cannot be written in a [a, b] list.
function flowItem(v) {
  if (v === '') return null;
  if (v === v.trim() && !/[,"'[\]{}#]|: |^[-?:&*!|>%@`](\s|$)/.test(v)) return v;
  if (!v.includes('"')) return `"${v}"`;
  if (!v.includes("'")) return `'${v}'`;
  return null;
}

/**
 * Serialise front matter in the canonical form used by templates and `crap new`.
 * parseRecord() reads the result back as the same data, for any strings and lists of strings without line breaks.
 */
export function formatFrontMatter(data) {
  const out = ['---'];
  for (const [k, value] of Object.entries(data)) {
    if (!/^[a-z][a-z0-9_]*$/.test(k)) throw new FrontMatterError(`"${k}" cannot be a front-matter key`);
    if (!Array.isArray(value)) { out.push(`${k}: ${formatScalar(value)}`); continue; }
    const items = value.map((v) => String(v));
    for (const v of items) if (lineBreak.test(v)) throw new FrontMatterError('a front-matter value cannot contain a line break');
    const flow = items.map(flowItem);
    // A list item that cannot be written between brackets, such as an empty one, uses "  - item" lines.
    if (flow.includes(null)) out.push(`${k}:`, ...items.map((v) => `  - ${quote(v)}`));
    else out.push(`${k}: [${flow.join(', ')}]`);
  }
  out.push('---');
  return out.join('\n');
}
