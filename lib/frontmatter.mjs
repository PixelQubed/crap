// Front matter for CRAP records, in CRAP's own grammar (docs/spec/records.md#front-matter):
//
//   key: value          a plain value, read exactly as written
//   key: "value"        a double-quoted value, in which \" is a quote and \\ a backslash
//   key: [a, "b"]       a list of plain or double-quoted items; [] is the empty list
//   key:                followed by one or more "  - item" lines: a list
//
// Nothing else is front matter. Earlier versions of CRAP read a looser form: single quotes, "#" comment lines, blank
// lines and freer spacing. A line in that form is read as they read it and reported in `legacy`, so that a store written
// before the grammar still loads; `crap check` makes it a warning in a store of format 0 and an error from format 1.

export class FrontMatterError extends Error {
  constructor(message, line) {
    super(line ? `line ${line}: ${message}` : message);
    this.line = line;
  }
}

// The characters a value may hold: YAML's printable characters, without the tab, the byte order mark and the characters
// some readers take for line breaks (NEL, U+2028 and U+2029). C0 and C1 controls, DEL, lone surrogates, U+FFFE and U+FFFF
// are not printable.
const VALUE_CHAR = /[\u0020-\u007e\u00a0-\u2027\u202a-\ud7ff\ue000-\ufefe\uff00-\ufffd\u{10000}-\u{10ffff}]/u;
const LINE_BREAK = /[\n\r\u0085\u2028\u2029]/;
const KEY = /^[a-z][a-z0-9_]*$/;
// A plain value cannot start with one of these.
const INDICATORS = new Set([...'-?:,[]{}#&*!|>\'"%@`']);

/** The first character of `s` that no value may hold, or null. */
function badChar(s) {
  for (const c of s) if (!VALUE_CHAR.test(c)) return c;
  return null;
}
const codePoint = (c) => `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`;
const describe = (c) => (c === '\t' ? 'a tab' : LINE_BREAK.test(c) ? 'a line break' : `the character ${codePoint(c)}`);

/**
 * Why `s` cannot be a plain value, or null when it can. `flow` is true for an item of a [a, b] list, which also cannot
 * hold a comma, a bracket, a brace or a quote.
 */
function plainProblem(s, flow) {
  if (s === '') return 'an empty value is written ""';
  const bad = badChar(s);
  if (bad) return `${describe(bad)} cannot be in front matter`;
  // White space is U+0020 or another space separator (Zs): what earlier versions removed from the ends of a value.
  if (s !== s.trim()) return 'a value that starts or ends with white space must be in double quotes';
  if (INDICATORS.has(s[0])) return `a value that starts with "${s[0]}" must be in double quotes`;
  if (s.at(-1) === ':') return 'a value that ends with ":" must be in double quotes';
  if (s.includes(': ')) return 'a value that contains ": " must be in double quotes';
  if (s.includes(' #')) return 'a value that contains " #" must be in double quotes';
  if (flow) {
    const m = /[,[\]{}"']/.exec(s);
    if (m) return `a list item that contains "${m[0]}" must be in double quotes`;
  }
  return null;
}

/** The double-quoted string that starts at s[i]: { value, end } with `end` just after the closing quote, or { error }. */
function readQuoted(s, i) {
  let value = '';
  for (let j = i + 1; j < s.length;) {
    const c = String.fromCodePoint(s.codePointAt(j));
    if (c === '"') return { value, end: j + 1 };
    if (c === '\\') {
      const next = s[j + 1];
      if (next !== '"' && next !== '\\') return { error: next === undefined ? 'a value ends with "\\"; write a backslash as \\\\' : `"\\${next}" is not an escape; inside double quotes only \\" and \\\\ are, so write a backslash as \\\\` };
      value += next;
      j += 2;
      continue;
    }
    if (!VALUE_CHAR.test(c)) return { error: `${describe(c)} cannot be in front matter` };
    value += c;
    j += c.length;
  }
  return { error: 'a double-quoted value has no closing quote' };
}

/** A whole scalar: one double-quoted string, or a plain value. { value } or { error }. */
function readScalar(s, flow) {
  if (s[0] === '"') {
    const q = readQuoted(s, 0);
    if (q.error) return q;
    if (q.end !== s.length) return { error: 'there is text after the closing quote' };
    return { value: q.value };
  }
  const problem = plainProblem(s, flow);
  return problem ? { error: problem } : { value: s };
}

/** A [a, b] list. { value } or { error }. Items are separated by ", ", and none is empty. */
function readFlow(s) {
  if (!s.endsWith(']')) return { error: 'a list that opens with "[" must end with "]"' };
  if (s === '[]') return { value: [] };
  const items = [];
  for (let i = 1; ;) {
    let item;
    if (s[i] === '"') {
      const q = readQuoted(s, i);
      if (q.error) return q;
      if (q.value === '') return { error: 'a list item cannot be empty' };
      item = q.value;
      i = q.end;
    } else {
      let j = i;
      while (j < s.length - 1 && s[j] !== ',') j++;
      item = s.slice(i, j);
      if (item === '') return { error: 'a list item cannot be empty' };
      const problem = plainProblem(item, true);
      if (problem) return { error: problem };
      i = j;
    }
    items.push(item);
    if (i === s.length - 1) return { value: items };
    if (!s.startsWith(', ', i) || i + 2 >= s.length - 1) return { error: 'list items are separated by ", ", a comma and one space' };
    i += 2;
  }
}

/** A field's value: a list, a double-quoted string or a plain value. { value } or { error }. */
const readValue = (s) => (s[0] === '[' ? readFlow(s) : readScalar(s, false));

/** A block list item. { value } or { error }. */
function readItem(s) {
  const r = readScalar(s, false);
  return r.error ? r : r.value === '' ? { error: 'a list item cannot be empty' } : r;
}

/**
 * One line in the grammar: { field: key, value }, { list: key } for "key:", { item: value }, or { error }.
 */
function strictLine(line) {
  if (line.startsWith('  - ')) {
    const r = readItem(line.slice(4));
    return r.error ? r : { item: r.value };
  }
  const m = /^([a-z][a-z0-9_]*):(.*)$/.exec(line);
  if (!m) return { error: `cannot read "${line.trim().slice(0, 40)}"; use "key: value"` };
  const [, key, rest] = m;
  if (rest === '') return { list: key };
  if (rest[0] !== ' ' || rest[1] === ' ' || rest.length === 1) return { error: `"${key}:" is followed by one space and the value` };
  const r = readValue(rest.slice(1));
  return r.error ? r : { field: key, value: r.value };
}

// How earlier versions read a line. Kept to read their records as they did.
const oldUnquote = (s) => {
  const t = s.trim();
  if (t.length >= 2 && ((t[0] === '"' && t.at(-1) === '"') || (t[0] === "'" && t.at(-1) === "'"))) return t.slice(1, -1);
  return t;
};
const oldFlow = (inner) => {
  const items = [];
  let cur = '', quote = null;
  for (const ch of inner) {
    if (quote) { if (ch === quote) quote = null; cur += ch; continue; }
    if (ch === '"' || ch === "'") { quote = ch; cur += ch; continue; }
    if (ch === ',') { items.push(cur); cur = ''; continue; }
    cur += ch;
  }
  if (cur.trim() !== '' || items.length) items.push(cur);
  return items.map(oldUnquote).filter((s) => s !== '');
};

/** A line as earlier versions read it: { skip: 'blank' | 'comment' }, { item }, { list }, { field, value }, or null. */
function oldLine(raw) {
  if (raw.trim() === '') return { skip: 'blank' };
  if (raw.trimStart().startsWith('#')) return { skip: 'comment' };
  const item = /^\s+-\s+(.*)$/.exec(raw);
  if (item) return { item: oldUnquote(item[1]), raw: item[1] };
  const m = /^([a-z][a-z0-9_]*):(?:\s+(.*))?$/.exec(raw);
  if (!m) return null;
  const v = (m[2] ?? '').trim();
  if (v === '') return { list: m[1] };
  if (v.startsWith('[')) return v.endsWith(']') ? { field: m[1], value: oldFlow(v.slice(1, -1)), raw: v } : null;
  return { field: m[1], value: oldUnquote(v), raw: v };
}

/** The line the writer would write for a field, or for a list item when `key` is null; null when it cannot be written. */
function rewrite(key, value) {
  try {
    if (key === null) return `  - ${formatScalar(value)}`;
    return `${key}: ${Array.isArray(value) ? formatList(value) : formatScalar(value)}`;
  } catch {
    return null;
  }
}

/** The message for a line that is read as earlier versions read it. `reason` says why the grammar does not read it. */
function legacyMessage(old, reason) {
  if (old.skip === 'comment') return 'a "#" comment line is not part of CRAP front matter, and is ignored, as earlier versions ignored it; remove it, or move the note into the body';
  if (old.skip === 'blank') return 'a blank line is not part of CRAP front matter, and is ignored, as earlier versions ignored it; remove it';
  const as = 'the line is read as earlier versions of CRAP read it';
  if ('list' in old) return `${reason}; ${as}, as the start of a list. Write "${old.list}:" with nothing after it, followed by its items, or "${old.list}: []"`;
  const isItem = 'item' in old;
  const how = isItem && old.item === '' ? null : rewrite(isItem ? null : old.field, isItem ? old.item : old.value);
  const fix = isItem && old.item === '' ? 'remove the line, since a list item cannot be empty'
    : how === null ? 'the value cannot be written in CRAP front matter, so change it' : `write the line as: ${how}`;
  if (/^'|[[,]\s*'/.test(old.raw)) return `single quotes are not part of CRAP front matter; ${as}${/''/.test(old.raw) ? ', with "\'\'" as two quotes' : ''}. Use double quotes, in which \\" is a quote and \\\\ a backslash: ${fix}`;
  return `${reason}; ${as}. ${fix[0].toUpperCase()}${fix.slice(1)}`;
}

/**
 * Split a document into { data, body, bodyLine, legacy }. `legacy` lists, as { line, message }, each line read as
 * earlier versions read it, outside the grammar. Throws FrontMatterError for front matter that no version reads.
 */
export function parseRecord(text) {
  const src = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const lines = src.split('\n');
  if (lines[0] !== '---') {
    if (/^---[ \t]+$/.test(lines[0])) throw new FrontMatterError('the first line must be exactly "---", with nothing after it', 1);
    if (lines[0].startsWith('---')) throw new FrontMatterError(`the first line must be exactly "---", not "${lines[0].slice(0, 20)}"`, 1);
    throw new FrontMatterError('a record must start with a "---" front matter block', 1);
  }
  const end = lines.indexOf('---', 1);
  const near = lines.findIndex((l, i) => i > 0 && (end < 0 || i < end) && l.startsWith('---') && l !== '---');
  if (near > 0) throw new FrontMatterError(`"${lines[near].slice(0, 20)}" is not a front-matter delimiter; the front matter ends at a line that is exactly "---"`, near + 1);
  if (end < 0) throw new FrontMatterError('front matter is not closed with a line that is exactly "---"', 1);

  const data = {}, legacy = [];
  // The key of the list that "key:" opened, while it may take items, and how many it has.
  let list = null;
  const closeList = () => {
    if (list && list.items === 0) legacy.push({ line: list.line, message: `"${list.key}:" has no items, and is read as an empty list, as earlier versions of CRAP read it; write it as "${list.key}: []"` });
    list = null;
  };
  for (let i = 1; i < end; i++) {
    const raw = lines[i], n = i + 1;
    const strict = strictLine(raw);
    let line = strict;
    if (strict.error) {
      const old = oldLine(raw);
      if (!old) throw new FrontMatterError(strict.error, n);
      // An item outside a list is an error in every version.
      if ('item' in old && !list) throw new FrontMatterError('a list item must follow "key:"', n);
      legacy.push({ line: n, message: legacyMessage(old, strict.error) });
      if (old.skip) continue;
      line = old;
    }
    if ('item' in line) {
      if (!list) throw new FrontMatterError('a list item must follow "key:"', n);
      data[list.key].push(line.item);
      list.items++;
      continue;
    }
    closeList();
    const key = line.field ?? line.list;
    if (Object.hasOwn(data, key)) throw new FrontMatterError(`duplicate key "${key}"`, n);
    if ('list' in line) { data[key] = []; list = { key, line: n, items: 0 }; } else data[key] = line.value;
  }
  closeList();
  legacy.sort((a, b) => a.line - b.line);
  return { data, body: lines.slice(end + 1).join('\n'), bodyLine: end + 2, legacy };
}

/**
 * Read a document as earlier versions of CRAP read it, before this grammar: { data, body, bodyLine }. The front matter
 * ended at the first later line that starts with "---", such as "--- " or "----". Used to read records from an earlier
 * revision that the grammar cannot read. Throws FrontMatterError when those versions could not read it either.
 */
export function parseAsEarlier(text) {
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
    const line = oldLine(raw);
    if (!line) throw new FrontMatterError(`cannot read "${raw.trim().slice(0, 40)}"; use "key: value"`, n);
    if (line.skip) return;
    if ('item' in line) {
      if (!listKey) throw new FrontMatterError('a list item must follow "key:"', n);
      data[listKey].push(line.item);
      return;
    }
    const key = line.field ?? line.list;
    if (Object.hasOwn(data, key)) throw new FrontMatterError(`duplicate key "${key}"`, n);
    listKey = null;
    if ('list' in line) { data[key] = []; listKey = key; } else data[key] = line.value;
  });
  return { data, body: src.slice(end + 4).replace(/^\n/, ''), bodyLine: src.slice(0, end + 4).split('\n').length + 1 };
}

const quote = (v) => `"${v.replace(/[\\"]/g, (c) => `\\${c}`)}"`;

/**
 * A scalar value as the parser reads it back: plain where that reads back the same, otherwise in double quotes.
 * Throws FrontMatterError for a value with a character front matter cannot hold, such as a line break or a tab, unless
 * `lenient`, for display, when such a value is quoted with the character as it is.
 */
export function formatScalar(value, { lenient = false } = {}) {
  const v = String(value);
  const bad = badChar(v);
  if (bad && !lenient) throw new FrontMatterError(`a front-matter value cannot contain ${describe(bad)}`);
  return !bad && plainProblem(v, false) === null ? v : quote(v);
}

/** An item of a [a, b] list. Throws FrontMatterError as formatScalar() does, and for an empty item unless `lenient`. */
function formatItem(value, { lenient = false } = {}) {
  const v = String(value);
  if (v === '' && !lenient) throw new FrontMatterError('a front-matter list item cannot be empty');
  const bad = badChar(v);
  if (bad && !lenient) throw new FrontMatterError(`a front-matter value cannot contain ${describe(bad)}`);
  return !bad && v !== '' && plainProblem(v, true) === null ? v : quote(v);
}

/** A list as [a, b], or []. */
export const formatList = (items, options) => `[${items.map((v) => formatItem(v, options)).join(', ')}]`;

/**
 * Serialise front matter in the canonical form used by `crap new`: each field on one line, lists as [a, b].
 * parseRecord() reads the result back as the same data, with nothing in `legacy`. Throws FrontMatterError for a key
 * outside the grammar and, unless `lenient`, for a value it cannot hold (see formatScalar).
 */
export function formatFrontMatter(data, options = {}) {
  const out = ['---'];
  for (const [k, value] of Object.entries(data)) {
    if (!KEY.test(k)) throw new FrontMatterError(`"${k}" cannot be a front-matter key`);
    out.push(`${k}: ${Array.isArray(value) ? formatList(value, options) : formatScalar(value, options)}`);
  }
  out.push('---');
  return out.join('\n');
}
