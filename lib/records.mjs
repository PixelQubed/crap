// Loading a CRAP store once, and checking the rules that span records.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRecord, FrontMatterError } from './frontmatter.mjs';
import { validate, assertSupported } from './schema.mjs';
import { diagnostic, unreadable, pathKey, CrapError } from './diagnostics.mjs';
import { scanRedaction } from './redaction.mjs';
import { decisionDigest, decidesEntry, decidesOf, sectionHeadings, BINDING_KINDS, NAMING_KINDS } from './binding.mjs';

export { CODES, FROM_FORMAT, diagnostic, CrapError } from './diagnostics.mjs';
export { decisionDigest } from './binding.mjs';

export const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const schema = JSON.parse(fs.readFileSync(path.join(packageRoot, 'schemas/record.schema.json'), 'utf8'));
assertSupported(schema);

/** Each record type: its id prefix, folder, and the body sections it must have. */
export const TYPES = {
  decision: { prefix: 'CRAP', dir: 'decisions', sections: ['Problem', 'Human contribution', 'Agent contribution', 'Alternatives', 'Challenges', 'Evidence', 'Decision', 'Consequences', 'Revisions'] },
  proposal: { prefix: 'PISS', dir: 'piss', sections: ['Proposal', 'Rationale', 'Assumptions', 'Validation', 'Outcome'] },
  challenge: { prefix: 'SNITCH', dir: 'snitch', sections: ['Original position', 'Challenge', 'Evidence', 'Resolution', 'What was learned'] },
  authority: { prefix: 'SIGH', dir: 'sigh', sections: ['Statement', 'Scope'] },
  evidence: { prefix: 'EV', dir: 'evidence', sections: ['Claim', 'Source', 'Reproduction'] },
};
const typeByPrefix = new Map(Object.entries(TYPES).map(([t, v]) => [v.prefix, t]));
const typeDirs = new Set(Object.values(TYPES).map((t) => t.dir));
const typeDirList = Object.values(TYPES).map((t) => `${t.dir}/`);
const inFolders = `${typeDirList.slice(0, -1).join(', ')} or ${typeDirList.at(-1)}`;

export const DEFAULT_CONFIG = {
  // Least to most restrictive. Projects may rename, add or reorder in crap/config.json.
  classifications: ['public', 'project', 'research', 'restricted', 'confidential', 'personal'],
  publishable: ['public'],
};

/**
 * The store format this tool reads and writes, kept in config.json as "format". A store without it is format 0, which
 * this tool also reads. Any change to stores that an older tool would misread raises the number.
 */
export const FORMAT = 1;

const SKIP = new Set(['.git', 'node_modules']);
const isStringList = (v) => Array.isArray(v) && v.every((s) => typeof s === 'string' && s !== '');

/**
 * Read crap/config.json: { classifications, publishable, format, public, file }, with the defaults for what it leaves out,
 * and file null when there is none. Throws CrapError config.format for a format newer than FORMAT, before reading any
 * other value, and config.invalid for a value of the wrong type.
 */
export function loadConfig(crapDir) {
  const file = path.join(crapDir, 'config.json');
  if (!fs.existsSync(file)) return { ...DEFAULT_CONFIG, format: 0, public: false, file: null };
  return parseConfig(fs.readFileSync(file, 'utf8'), file);
}

/**
 * Read the text of a config.json, as loadConfig() does, for a file or for text read elsewhere, such as an earlier revision
 * (`file` is then undefined). Throws CrapError config.format or config.invalid.
 */
export function parseConfig(text, file) {
  const invalid = (reason) => new CrapError('config.invalid', reason, file);
  let cfg;
  try {
    cfg = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch (e) {
    throw invalid(`not valid JSON (${e.message})`);
  }
  if (typeof cfg !== 'object' || cfg === null || Array.isArray(cfg)) throw invalid('must be a JSON object');
  // The format first: a newer format may give the other keys a meaning this tool does not know.
  const format = 'format' in cfg ? cfg.format : 0;
  if (!Number.isInteger(format) || format < 0) throw invalid('format must be a whole number, 0 or more');
  if (format > FORMAT) throw new CrapError('config.format', `this store uses format ${format}; upgrade CRAP to read it`, file);
  const out = { ...DEFAULT_CONFIG, public: false, ...cfg, format, file };
  if (!isStringList(out.classifications) || !out.classifications.length) throw invalid('classifications must be a non-empty list');
  if (!('publishable' in cfg)) {
    // The default, "public", where the store has that classification; otherwise nothing is publishable.
    out.publishable = DEFAULT_CONFIG.publishable.filter((p) => out.classifications.includes(p));
  } else {
    if (!isStringList(out.publishable)) throw invalid('publishable must be a list of classifications');
    for (const p of out.publishable) if (!out.classifications.includes(p)) throw invalid(`publishable "${p}" is not a classification`);
  }
  if (typeof out.public !== 'boolean') throw invalid('public must be true or false');
  if (out.public && !out.publishable.length) throw invalid('a public store needs at least one publishable classification');
  return out;
}

/**
 * Whether `dir` is a store: a folder named "crap" that holds config.json, which `crap init` writes. When `explicit` is true
 * (the folder was named by the user), a folder that holds only type folders is a store too, because the specification lets
 * config.json be omitted. A search never accepts one, so an ordinary folder named "crap" is not mistaken for a store.
 */
export function isStore(dir, { explicit = false } = {}) {
  const d = path.resolve(dir);
  if (pathKey(path.basename(d)) !== 'crap') return false;
  if (fs.existsSync(path.join(d, 'config.json'))) return true;
  return explicit && [...typeDirs].some((n) => fs.existsSync(path.join(d, n)));
}

/** Whether `dir` is the top of a Git working tree, repository or submodule: it contains .git, a folder or a file. */
export const hasGit = (dir) => fs.existsSync(path.join(dir, '.git'));

/**
 * The store that covers `start`: for each folder from `start` upwards, the folder itself when it is a store, then its
 * crap/ folder. The walk stops at the first folder that contains .git (a folder or a file), after checking it, and at the
 * file-system root. Returns null when there is none.
 */
export function findStoreFrom(start) {
  for (let dir = path.resolve(start); ;) {
    if (isStore(dir)) return dir;
    const inside = path.join(dir, 'crap');
    if (isStore(inside)) return inside;
    if (hasGit(dir)) return null;
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

/**
 * Find the store a command works on, or null.
 *   With a project: the project if it is itself a store, otherwise its crap/ folder if that is a store. Nothing above it.
 *     A folder that holds only type folders is accepted here.
 *   Without one: the store found by walking up from the current folder (see findStoreFrom).
 */
export function findStore(project) {
  if (project === undefined) return findStoreFrom('.');
  const r = path.resolve(project);
  if (isStore(r, { explicit: true })) return r;
  const inside = path.join(r, 'crap');
  return isStore(inside, { explicit: true }) ? inside : null;
}

/**
 * Every other store below the project folder `root`, as the store folders, in order. `crapDir` itself and `node_modules` are
 * skipped, and so is every folder below `root` that contains .git (a submodule, another repository or a worktree). A store
 * found is not searched, but the folders beside it are. Symbolic links are not followed. Only a folder with config.json counts.
 */
export function nestedStores(root, crapDir) {
  const out = [];
  const walk = (dir) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
      if (!e.isDirectory() || SKIP.has(e.name)) continue;
      const p = path.join(dir, e.name);
      if (pathKey(p) === pathKey(crapDir)) continue;
      if (isStore(p)) { out.push(p); continue; }
      if (hasGit(p)) continue;
      walk(p);
    }
  };
  walk(root);
  return out;
}

// Every reference-valued field, in the order problems are reported.
// `challenger` and `challenged` name roles (human, agent, ...), not records, so they are not here.
export const REFERENCE_FIELDS = ['refs', 'evidence', 'derived_from', 'supersedes', 'superseded_by', 'promoted_to', 'declassified_by', 'authority', 'decides', 'revoked_by'];

/**
 * Yield { field, target } for each record id a record's front matter refers to. `authority: none` is not a reference.
 * A "decides:" entry refers to the record its ID names, without the digest.
 */
export function* edges(data) {
  for (const field of REFERENCE_FIELDS) {
    const v = data[field];
    if (v === undefined) continue;
    for (const target of Array.isArray(v) ? v : [v]) {
      if (typeof target !== 'string' || target === '') continue;
      if (field === 'authority' && target === 'none') continue;
      yield { field, target: field === 'decides' ? decidesEntry(target).id : target };
    }
  }
}

/**
 * Depth-first search from the record `start` along the reference fields in `fields`, using edges().
 *
 *   get(id)          a record's front matter, or undefined when it is missing or ambiguous
 *   pass(data, id)   whether the search continues through a record it reached (default: always)
 *   seen             ids already searched; shared between calls, so that each record is searched once
 *
 * `start` is never reached again. Returns { reached, cycle }: the ids reached, in order, and the first loop
 * found back onto the current path as a list of ids that starts and ends with the same id, or null.
 * The search uses its own stack, so a long chain cannot overflow the call stack.
 */
export function search(start, fields, get, { pass = () => true, seen = new Set() } = {}) {
  const reached = [];
  let cycle = null;
  const out = (id) => [...edges(get(id) ?? {})].filter((e) => fields.includes(e.field)).map((e) => e.target);
  seen.add(start);
  const trail = [start], onPath = new Set(trail), stack = [out(start)];
  while (stack.length) {
    const next = stack.at(-1);
    if (!next.length) { stack.pop(); onPath.delete(trail.pop()); continue; }
    const id = next.shift();
    if (onPath.has(id)) { cycle ??= [...trail.slice(trail.indexOf(id)), id]; continue; }
    if (seen.has(id)) continue;
    seen.add(id);
    const data = get(id);
    if (!data) continue;
    reached.push(id);
    if (!pass(data, id)) continue;
    trail.push(id); onPath.add(id); stack.push(out(id));
  }
  return { reached, cycle };
}

/**
 * `crap new` writes a record to a temporary file in its type folder, then links it into place.
 * The name starts with a dot and does not end in ".md", so no reader takes it for a record.
 */
export const TEMPORARY_FILE = /^\.(CRAP|PISS|SNITCH|SIGH|EV)-[0-9A-Za-z]+\.tmp-[0-9a-f]+$/;
export const temporaryName = (id, suffix) => `.${id}.tmp-${suffix}`;

/** Every Markdown file (any case of .md) under dir, without following symbolic links. */
function markdownUnder(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) markdownUnder(p, out);
    else if (/\.md$/i.test(e.name)) out.push(p);
  }
  return out;
}

/**
 * Read a store once. Returns
 *   { config, records, byId, ambiguous, diagnostics, texts, others }
 * where byId maps each unambiguous id to its record, ambiguous holds ids used by more than one record,
 * diagnostics lists files that could not be read as records (errors), and Markdown files that are not
 * records and temporary files left by "crap new" (warnings), and texts maps each record file, by pathKey(), to its text (null when unreadable), for the link checker.
 * others lists the Markdown files under crap/ that are not records: crap/README.md and the files reported as store.unrecognised.
 * Throws CrapError when config.json is invalid.
 */
export function loadStore(crapDir) {
  const config = loadConfig(crapDir);
  const records = [], diagnostics = [], texts = new Map(), loaded = new Set();
  for (const [type, t] of Object.entries(TYPES)) {
    const dir = path.join(crapDir, t.dir);
    if (!fs.existsSync(dir)) continue;
    const names = fs.readdirSync(dir).sort();
    for (const name of names.filter((n) => TEMPORARY_FILE.test(n)))
      diagnostics.push(diagnostic('store.temporary', path.join(dir, name), 'a temporary file left by an interrupted "crap new"; delete it once no command is running'));
    for (const name of names.filter((n) => n.endsWith('.md'))) {
      const file = path.join(dir, name);
      loaded.add(pathKey(file));
      let text;
      try {
        text = fs.readFileSync(file, 'utf8');
      } catch (e) {
        // Recorded as null so that the link checker does not read or report the file again.
        texts.set(pathKey(file), null);
        diagnostics.push(diagnostic('file.unreadable', file, unreadable(e)));
        continue;
      }
      texts.set(pathKey(file), text);
      try {
        const { data, body, bodyLine, legacy } = parseRecord(text);
        records.push({ file, name, folderType: type, data, body, bodyLine });
        // Lines in a form that earlier versions read: a warning in a store of format 0, and an error from format 1.
        for (const l of legacy) diagnostics.push(diagnostic('frontmatter.legacy', file, l.message, { line: l.line, id: data.id, format: config.format }));
      } catch (e) {
        diagnostics.push(diagnostic('parse.frontmatter', file, e instanceof FrontMatterError ? e.message : String(e?.message ?? e)));
      }
    }
  }
  // Every other Markdown file under crap/ is reported, so nothing that looks like a record is silently ignored.
  // They are kept in `others`, with crap/README.md, because a public store publishes them too.
  const readme = path.join(crapDir, 'README.md').toLowerCase();
  const others = [];
  if (fs.existsSync(crapDir) && fs.statSync(crapDir).isDirectory()) {
    for (const file of markdownUnder(crapDir).sort()) {
      if (loaded.has(pathKey(file))) continue;
      others.push(file);
      if (file.toLowerCase() === readme) continue;
      const parts = path.relative(crapDir, file).split(path.sep);
      const reason = parts.length === 2 && typeDirs.has(pathKey(parts[0]))
        ? 'not read as a record: a record file name must end in ".md", in lower case'
        : `not read as a record: records belong directly in ${inFolders}`;
      diagnostics.push(diagnostic('store.unrecognised', file, reason));
    }
  }
  const byId = new Map(), ambiguous = new Set();
  for (const rec of records) {
    const id = rec.data.id;
    if (typeof id !== 'string' || !id) continue;
    if (byId.has(id) || ambiguous.has(id)) { ambiguous.add(id); byId.delete(id); } else byId.set(id, rec);
  }
  return { config, records, byId, ambiguous, diagnostics, texts, others };
}

/** Read the records only. Kept for callers of the earlier interface; problems are diagnostics. */
export function loadRecords(crapDir) {
  const { records, diagnostics } = loadStore(crapDir);
  return { records, problems: diagnostics };
}

// SIGH kinds that can decide. An objective or constraint is context, not approval.
export const DECIDING_KINDS = ['decision', 'acceptance', 'rejection', 'review', 'override', 'delegation'];
// The SIGH kinds that may list decisions in "decides:": a review may, with or without digests.
const NAMING = [...BINDING_KINDS, ...NAMING_KINDS, 'review'];
// The kinds a proposed decision may cite in "authority:", as context.
const CONTEXT_KINDS = ['objective', 'constraint', 'delegation', 'review'];
// The kind of SIGH that cannot back each outcome: an acceptance cannot reject a decision, and a rejection cannot accept one.
const OPPOSED_KIND = { accepted: 'rejection', rejected: 'acceptance' };
const DIGEST = /^sha256:[0-9a-f]{64}$/;
/** A date as YYYY-MM-DD, or null when it is missing or not in that form. Such dates compare correctly as text. */
const dated = (v) => (typeof v === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v) ? v : null);

/**
 * When a SIGH record that a decision names in "authority:" stopped being in force:
 *   null                    it is active
 *   { void: true, why }     it was revoked from the start: "revocation: void", or a revocation whose date is not known
 *   { how, by, date }       it was superseded or revoked by the record `by`, from that record's date (null when unknown)
 */
function ending(a, get) {
  if (a.status === 'revoked') {
    const date = typeof a.revoked_by === 'string' ? dated(get(a.revoked_by)?.date) : null;
    if (a.revocation === 'void') return { void: true, date, why: 'void from the start ("revocation: void")' };
    if (typeof a.revoked_by !== 'string') return { void: true, date, why: 'and no "revoked_by:" names the record that revoked it, so it is void from the start' };
    if (!date) return { void: true, date, why: `by ${a.revoked_by}, whose date is not known, so it is void from the start` };
    return { how: 'revoked', by: a.revoked_by, date };
  }
  if (a.status === 'superseded') return { how: 'superseded', by: a.superseded_by, date: dated(get(a.superseded_by)?.date) };
  return null;
}

/**
 * For each decision id, the active SIGH records that could decide it again, as [{ s, digest }]: a decision or override
 * that names it, or an acceptance, rejection or review that names it with a digest (checked against the text when used).
 * A delegation never decides a named decision again, and a review without a digest is context.
 */
function decidersOf(byId) {
  const out = new Map();
  for (const rec of byId.values()) {
    const s = rec.data;
    if (s.type !== 'authority' || s.status !== 'active' || !REDECIDING_KINDS.includes(s.kind)) continue;
    for (const e of decidesOf(s)) {
      if (!['decision', 'override'].includes(s.kind) && !e.digest) continue;
      if (!out.has(e.id)) out.set(e.id, []);
      out.get(e.id).push({ s, digest: e.digest });
    }
  }
  return out;
}
const REDECIDING_KINDS = ['decision', 'override', 'acceptance', 'rejection', 'review'];
/** The later of two dates, or null when either is unknown. */
const later = (x, y) => (x && y ? (x > y ? x : y) : null);
// Origins that need cited evidence before a claim is verified, and origins that can ground such a claim.
const INFERENTIAL = ['inferred', 'unknown', 'derived'];
const GROUNDING = ['observed', 'documented', 'human-specified'];
const VERIFIED = ['verified', 'partially-verified'];
/** Evidence that still counts: current, and neither refuted nor disputed. */
const live = (e) => e.type === 'evidence' && e.status === 'current' && !['refuted', 'disputed'].includes(e.verification);
/** A noun with its indefinite article. */
const an = (word) => `${/^[aeiou]/.test(String(word)) ? 'an' : 'a'} ${word}`;
/** The ids a record names in one reference field. */
const targets = (data, field) => [...edges(data)].filter((e) => e.field === field).map((e) => e.target);

/**
 * The ids of every grounded evidence record: live, and either of a grounding origin or citing, in "evidence:",
 * a grounded record. Worked backwards from the grounding records, so each record is visited once, and a record
 * whose only support is a loop is never grounded. Ambiguous ids are not in byId, so nothing is grounded through them.
 */
function groundedEvidence(byId) {
  const citedBy = new Map();
  for (const [id, rec] of byId) for (const t of targets(rec.data, 'evidence')) {
    if (!citedBy.has(t)) citedBy.set(t, []);
    citedBy.get(t).push(id);
  }
  const queue = [...byId].filter(([, rec]) => live(rec.data) && GROUNDING.includes(rec.data.origin)).map(([id]) => id);
  const grounded = new Set(queue);
  while (queue.length) for (const id of citedBy.get(queue.pop()) ?? []) {
    if (!grounded.has(id) && live(byId.get(id).data)) { grounded.add(id); queue.push(id); }
  }
  return grounded;
}

/**
 * The redaction problems of one published Markdown text, in a public store: each block at its opening marker, each
 * closing marker with no block open, and each other mention of "crap:redact" outside code (see lib/redaction.mjs).
 * `firstLine` is the file line of the text's first line. Returns [{ line, message }], in line order.
 */
function redactionProblems(text, firstLine = 1) {
  const { markers, mentions } = scanRedaction(text);
  const out = [];
  let open = false;
  for (const m of markers) {
    if (!m.closing && !open) out.push({ line: m.line, message: 'a "crap:redact" block in a public store publishes the text it marks, because redaction applies only to exports; remove the text' });
    else if (m.closing && !open) out.push({ line: m.line, message: 'a closing "/crap:redact" marker with no block open, in a public store; remove the marker, and any text meant to be redacted' });
    open = !m.closing;
  }
  for (const m of mentions) out.push({ line: m.line, message: 'mentions crap:redact outside code; a public store cannot hold redaction markers. Put an example in a closed code fence or in inline code on one line' });
  return out.sort((a, b) => a.line - b.line).map((p) => ({ ...p, line: firstLine + p.line - 1 }));
}

/**
 * In a store that config.json declares public, every record is published as it stands: its classification must be
 * publishable, and its body must hold no redaction marker, because redaction applies only to exports. An unknown
 * classification is reported once, as classification.unknown. Runs for records without an id as well, since they are
 * published too.
 */
function checkPublic(rec, config, rank, problems) {
  const d = rec.data;
  const add = (code, message, line) => problems.push(diagnostic(code, rec.file, message, { line, id: d.id }));
  if (rank(d.classification) >= 0 && !config.publishable.includes(d.classification))
    add('publication.classification', `classification "${d.classification}" is not publishable, and crap/config.json declares this store public; publishable: ${config.publishable.join(', ')}`);
  for (const p of redactionProblems(rec.body, rec.bodyLine ?? 1)) add('publication.redaction', p.message, p.line);
}

/**
 * The redaction problems of the Markdown files under a public store that are not records, such as crap/README.md.
 * Each is read once, through `texts`; a file that cannot be read is reported as file.unreadable.
 */
function checkPublicOthers(store, problems) {
  const texts = store.texts ?? new Map();
  for (const file of store.others ?? []) {
    const key = pathKey(file);
    if (!texts.has(key)) {
      try {
        texts.set(key, fs.readFileSync(file, 'utf8'));
      } catch (e) {
        // Recorded as null so that the link checker does not read or report the file again.
        texts.set(key, null);
        problems.push(diagnostic('file.unreadable', file, unreadable(e)));
      }
    }
    const text = texts.get(key);
    if (text === null) continue;
    for (const p of redactionProblems(text)) problems.push(diagnostic('publication.redaction', file, p.message, { line: p.line }));
  }
}

/** Check the rules within and across the records of a loaded store. Returns { config, records, problems }. */
export function checkStore(store) {
  const { config, records, byId, ambiguous } = store;
  const problems = [...store.diagnostics];
  if (config.public) checkPublicOthers(store, problems);
  const add = (rec, code, message) => problems.push(diagnostic(code, rec.file, message, { id: rec.data.id, format: config.format }));
  const first = new Map();
  const rank = (c) => config.classifications.indexOf(c);

  for (const rec of records) {
    const d = rec.data;
    // One problem per field: that it is not allowed on the record at all, or else the first rule its value breaks.
    const fields = new Map();
    for (const e of validate(schema, d)) if (!fields.has(e.path) || (e.scope && !fields.get(e.path).scope)) fields.set(e.path, e);
    for (const e of fields.values()) add(rec, 'schema.invalid', `${e.path} ${e.message}`);
    if (config.public) checkPublic(rec, config, rank, problems);
    if (typeof d.id !== 'string' || !d.id) continue;
    if (first.has(d.id)) add(rec, 'id.duplicate', `duplicate id ${d.id} (also ${path.basename(first.get(d.id).file)})`);
    else first.set(d.id, rec);
    const expectType = typeByPrefix.get(d.id.split('-')[0]);
    if (expectType && expectType !== rec.folderType) add(rec, 'id.folder', `${d.id} belongs in ${TYPES[expectType].dir}/, not ${TYPES[rec.folderType].dir}/`);
    if (d.type && d.type !== rec.folderType) add(rec, 'id.folder', `type "${d.type}" does not match its folder ${TYPES[rec.folderType].dir}/`);
    if (!rec.name.startsWith(`${d.id}-`) && rec.name !== `${d.id}.md`) add(rec, 'file.name', `file name must be "${d.id}.md" or start with "${d.id}-"`);
    if (d.classification && rank(d.classification) < 0) add(rec, 'classification.unknown', `classification "${d.classification}" is not in ${config.file ? 'crap/config.json' : 'the default list'}: ${config.classifications.join(', ')}`);
    const have = sectionHeadings(rec.body);
    for (const s of TYPES[rec.folderType].sections) if (!have.has(s)) add(rec, 'section.missing', `missing section "## ${s}"`);
  }

  // Never choose a winner for a conflicted authority, evidence or lineage link.
  const get = (id) => ambiguous.has(id) ? undefined : byId.get(id)?.data;
  const grounded = groundedEvidence(byId);
  const deciders = decidersOf(byId);
  /**
   * Whether an active SIGH record other than `a` decides the decision `d` again after `a` ended: a decision or override
   * that names it, or an acceptance, rejection or review whose digest matches the current Decision section, of the
   * decision's polarity, and dated on or after the end when that date is known.
   */
  const redecidedBy = (d, a, end) => (deciders.get(d.id) ?? []).some(({ s, digest }) =>
    s !== a && OPPOSED_KIND[d.status] !== s.kind
    && (!end.date || (dated(s.date) !== null && dated(s.date) >= end.date))
    && (!digest || digestFor(d.id).digest === digest));
  // Each decision's current Decision digest, worked out once.
  const digests = new Map();
  const digestFor = (id) => {
    if (!digests.has(id)) digests.set(id, decisionDigest(byId.get(id).body));
    return digests.get(id);
  };
  for (const rec of records) {
    const d = rec.data;
    if (!d.id) continue;
    // Every reference resolves.
    for (const { field, target } of edges(d)) {
      if (ambiguous.has(target)) add(rec, 'ref.ambiguous', `${field}: ${target} is ambiguous`);
      else if (!byId.has(target)) add(rec, 'ref.missing', `${field}: ${target} does not exist`);
    }

    // No fabricated approval: an accepted or rejected decision cites a human authority record that was in force when it
    // was given, of a kind that can make that outcome, and that names the decision in "decides:".
    if (d.type === 'decision' && ['accepted', 'rejected'].includes(d.status) && !ambiguous.has(d.authority)) {
      const a = get(d.authority);
      const end = a?.type === 'authority' ? ending(a, get) : null;
      // When the authority was given: no earlier than the SIGH record's date, when the human acted, nor than the decision
      // record's date, when the decision was written. Unknown is null.
      const given = later(dated(a?.date), dated(d.date));
      // A review that accepts or rejects a decision binds the text, as an acceptance or rejection does.
      const binds = BINDING_KINDS.includes(a?.kind) || a?.kind === 'review';
      const entry = a ? decidesOf(a).find((e) => e.id === d.id) : undefined;
      // Decided again by an active SIGH record after the authority ended; that record is checked on its own.
      const covered = a?.type === 'authority' && end && redecidedBy(d, a, end);
      const when = given ? `the later of its date and this decision's, ${given}, is not before it` : 'the date it was given is not known';
      if (!a) add(rec, 'authority.missing', `${d.status === 'accepted' ? 'an' : 'a'} ${d.status} decision needs "authority:" naming the SIGH record that ${d.status === 'accepted' ? 'accepted' : 'rejected'} it`);
      else if (a.type !== 'authority') add(rec, 'ref.type', `authority: ${d.authority} is not a SIGH record`);
      // Revoked from the start, or before the decision: reported whatever its kind, unless the decision was decided again.
      else if (end?.void && !covered) add(rec, 'authority.revoked', `authority: ${d.authority} was revoked, ${end.why}`);
      else if (end?.how === 'revoked' && !(given && given < end.date) && !covered) add(rec, 'authority.revoked', `authority: ${d.authority} was revoked by ${end.by} on ${end.date}, and ${when}`);
      else if (!DECIDING_KINDS.includes(a.kind)) add(rec, 'authority.kind', `authority: ${d.authority} is a ${a.kind}; only ${DECIDING_KINDS.join(', ')} can decide`);
      else if (OPPOSED_KIND[d.status] === a.kind) add(rec, 'authority.polarity', `authority: ${d.authority} is ${an(a.kind)}, which cannot make a decision ${d.status}`);
      else if (!covered) {
        // The approval names what it approves. A delegation covers decisions made after it, within its scope, so it need not.
        if (a.kind !== 'delegation' && !entry)
          add(rec, 'binding.missing', `authority: ${d.authority} does not name ${d.id} in "decides:"; ${binds ? `add the entry that "crap accept ${d.id}" prints` : `add ${d.id} to it`}`);
        // An acceptance or rejection without a digest is reported on the SIGH record itself; a review is reported here,
        // because only the decision shows that the review accepted or rejected it.
        else if (a.kind === 'review' && !entry.digest)
          add(rec, 'binding.form', `authority: ${d.authority} is a review that made this decision ${d.status}, so its "decides:" entry needs the digest of the Decision section, as ${d.id}@sha256:<hex>; "crap accept ${d.id}" prints it`);
        // An authority that ended still binds the text it decided: the check of active records does not reach it.
        if (end && binds && DIGEST.test(entry?.digest ?? '')) {
          const now = digestFor(d.id);
          if (now.problem) add(rec, 'binding.digest', `${d.id} ${now.problem}; ${d.authority} decided a digest of it, which nothing now matches`);
          else if (now.digest !== entry.digest)
            add(rec, 'binding.digest', `${d.authority} decided this decision's Decision section with digest ${entry.digest}, but the section now has ${now.digest}; restore the text that was decided, or record a human's decision on the new text in a new SIGH record`);
        }
        // Authority that ended covers what it decided before it ended. Both the authority and the decision must come first.
        if (end) {
          if (given && end.date && given < end.date)
            add(rec, 'authority.ended', `authority: ${d.authority} was ${end.how} by ${end.by} on ${end.date}, after it was given on ${given}; the decision stands, and new decisions cite the authority in force`);
          else add(rec, 'authority.superseded', `authority: ${d.authority} was superseded by ${end.by ?? 'an unnamed record'}${end.date ? ` on ${end.date}, and ${when}` : ', on a date that is not known'}; no active SIGH record decides ${d.id} again`);
        }
      }
    }
    // Only a decision is accepted or rejected, so only a decision names an authority. The schema reports "authority:", like
    // every field, on a record of a type that does not have it.
    if (d.type === 'decision' && d.status === 'proposed' && d.authority && d.authority !== 'none') {
      const a = get(d.authority);
      if (a && !CONTEXT_KINDS.includes(a.kind)) add(rec, 'authority.kind', `a proposed decision can cite only an objective, constraint, delegation or review as context, not a ${a.kind}`);
    }

    // Binding: a SIGH record that decides names its decisions in "decides:", an acceptance or rejection with the digest of
    // the Decision section it decided. An active one's digest must match the decision's current Decision section.
    if (d.decides !== undefined) {
      const type = d.type ?? rec.folderType;
      const binds = BINDING_KINDS.includes(d.kind);
      const verb = { acceptance: 'accepted', rejection: 'rejected', review: 'reviewed' }[d.kind];
      // On a record that is not a SIGH record, the schema reports the field.
      if (type !== 'authority') { /* schema.invalid */ }
      else if (!NAMING.includes(d.kind)) add(rec, 'binding.form', `${an(d.kind ?? 'SIGH record of no kind')} decides nothing, so it has no "decides:"; only ${NAMING.join(', ')} name decisions`);
      else {
        const named = new Set();
        for (const e of decidesOf(d)) {
          if (named.has(e.id)) add(rec, 'binding.form', `decides: ${e.id} is named more than once`);
          named.add(e.id);
          if (binds && !e.digest) add(rec, 'binding.form', `decides: ${e.id} needs the digest of the Decision section it ${verb}, as ${e.id}@sha256:<hex>; "crap accept ${e.id}" prints it`);
          else if (NAMING_KINDS.includes(d.kind) && e.digest) add(rec, 'binding.form', `decides: ${e.id} has a digest, but ${an(d.kind)} names a decision by its ID alone`);
          const t = get(e.id);
          if (!t) continue; // reported as ref.missing or ref.ambiguous
          if (t.type !== 'decision') { add(rec, 'binding.target', `decides: ${e.id} is ${an(t.type ?? 'untyped')} record, not a decision`); continue; }
          // A superseded or revoked SIGH record keeps the digest of what it decided then. A review's digest is checked
          // whenever it has one, like an acceptance's.
          if (!verb || d.status !== 'active' || !DIGEST.test(e.digest ?? '')) continue;
          const now = digestFor(e.id), target = byId.get(e.id);
          if (now.problem) problems.push(diagnostic('binding.digest', target.file, `${e.id} ${now.problem}; ${d.id} ${verb} a digest of it, which nothing now matches`, { id: e.id, format: config.format }));
          else if (now.digest !== e.digest)
            problems.push(diagnostic('binding.digest', target.file, `${d.id} ${verb} this decision's Decision section with digest ${e.digest}, but the section now has ${now.digest}; restore the text that was ${verb}, or record a human's decision on the new text in a new SIGH record that supersedes ${d.id}`, { id: e.id, format: config.format }));
        }
      }
    }
    // Lifecycle links.
    if (d.status === 'superseded' && !d.superseded_by) add(rec, 'lineage.status', 'a superseded record needs "superseded_by:"');
    if (d.superseded_by && d.status !== 'superseded') add(rec, 'lineage.status', '"superseded_by:" needs status superseded');
    // Only a SIGH record has these fields; on another record the schema reports them.
    if (d.type === 'authority') for (const f of ['revoked_by', 'revocation']) if (d[f] !== undefined && d.status !== 'revoked') add(rec, 'lineage.status', `"${f}:" needs status revoked`);
    if (typeof d.revoked_by === 'string' && get(d.revoked_by) && get(d.revoked_by).type !== 'authority') add(rec, 'ref.type', `revoked_by: ${d.revoked_by} is not a SIGH record`);
    if (d.type === 'proposal' && d.status === 'promoted') {
      if (!d.promoted_to) add(rec, 'lineage.status', 'a promoted proposal needs "promoted_to:" naming its decision');
      else if (get(d.promoted_to) && get(d.promoted_to).type !== 'decision') add(rec, 'ref.type', `promoted_to: ${d.promoted_to} is not a decision`);
    }
    // Lineage: a record is replaced by another record of its type, which names it back, and never by itself or in a loop.
    const successors = targets(d, 'superseded_by'), predecessors = targets(d, 'supersedes');
    if (successors.includes(d.id) || predecessors.includes(d.id)) add(rec, 'lineage.self', 'a record cannot supersede itself');
    for (const id of successors) {
      const s = id === d.id ? undefined : get(id);
      if (!s) continue;
      if (s.type !== d.type) add(rec, 'lineage.type', `superseded_by: ${id} is ${an(s.type)} record; ${an(d.type)} record is superseded by ${an(d.type)} record`);
      if (!targets(s, 'supersedes').includes(d.id)) add(rec, 'lineage.mismatch', `superseded_by: ${id}, but ${id} does not list ${d.id} in "supersedes:"`);
      // A draft cannot retire a decision: the successor is accepted, or was itself superseded and is checked in turn.
      if (d.type === 'decision' && s.type === 'decision' && !['accepted', 'superseded'].includes(s.status))
        add(rec, 'lineage.successor', `superseded_by: ${id} is ${s.status}; only an accepted decision can supersede a decision`);
    }
    for (const id of predecessors) {
      const p = id === d.id ? undefined : get(id);
      if (!p) continue;
      if (p.type !== d.type) add(rec, 'lineage.type', `supersedes: ${id} is ${an(p.type)} record; ${an(d.type)} record supersedes ${an(d.type)} record`);
      const back = targets(p, 'superseded_by');
      if (!back.includes(d.id)) add(rec, 'lineage.mismatch', `supersedes: ${id}, but ${id} ${back.length ? `names ${back.join(', ')} in "superseded_by:"` : 'has no "superseded_by:"'}`);
    }

    // Declassification is a human decision that is still in force, so it needs the same kind of authority as a decision.
    if (d.declassified_by && !ambiguous.has(d.declassified_by)) {
      const s = get(d.declassified_by);
      if (d.declassified_by === d.id) add(rec, 'declassification.self', 'declassified_by: a record cannot declassify itself');
      else if (!s) { /* reported as ref.missing */ }
      else if (s.type !== 'authority') add(rec, 'ref.type', `declassified_by: ${d.declassified_by} is not a SIGH record`);
      else if (s.status === 'revoked') add(rec, 'declassification.revoked', `declassified_by: ${d.declassified_by} was revoked`);
      else if (!DECIDING_KINDS.includes(s.kind)) add(rec, 'declassification.kind', `declassified_by: ${d.declassified_by} is ${an(s.kind)}; only ${DECIDING_KINDS.join(', ')} can declassify`);
      else if (s.status === 'superseded') add(rec, 'declassification.superseded', `declassified_by: ${d.declassified_by} was superseded${s.superseded_by ? ` by ${s.superseded_by}` : ''}; cite the authority in force`);
    }

    // Never silently promote an inference: verified needs cited evidence unless observed directly.
    const cited = targets(d, 'evidence');
    if (cited.includes(d.id)) add(rec, 'evidence.self', `evidence: ${d.id} is this record; a record cannot be its own evidence`);
    // Evidence of unknown origin cannot be verified at all, so citing evidence cannot help it.
    if (d.type === 'evidence' && d.verification === 'verified' && d.origin === 'unknown') add(rec, 'verification.evidence', 'evidence of unknown origin cannot be verified');
    else if (VERIFIED.includes(d.verification) && INFERENTIAL.includes(d.origin) && !(d.evidence ?? []).length)
      add(rec, 'verification.evidence', `origin "${d.origin}" cannot be ${d.verification} without "evidence:"`);
    else if (VERIFIED.includes(d.verification) && INFERENTIAL.includes(d.origin)) {
      // The cited evidence must lead, through "evidence:" alone, to evidence that grounds it. A path back through this
      // record grounds it only if this record also has a path of its own, so a record it cites must be grounded.
      if (!cited.some((id) => id !== d.id && grounded.has(id))) {
        const why = cited.map((id) => {
          const e = id === d.id ? undefined : get(id);
          if (id === d.id) return `${id} is this record`;
          if (!e) return `${id} ${ambiguous.has(id) ? 'is ambiguous' : 'does not exist'}`;
          if (e.type !== 'evidence') return `${id} is not an evidence record`;
          if (e.status !== 'current') return `${id} is ${e.status}`;
          if (['refuted', 'disputed'].includes(e.verification)) return `${id} is ${e.verification}`;
          return `${id} is ${e.origin ?? 'of no stated origin'} and leads to no such evidence`;
        });
        add(rec, 'verification.grounding', `origin "${d.origin}" cannot be ${d.verification}: its evidence leads to no current, unrefuted, undisputed evidence of ${GROUNDING.join(', ')} origin (${why.join('; ')})`);
      }
    }
    // A proposal marked verified without citing any evidence needs a reviewer's judgement (an inference is an error above).
    if (d.type === 'proposal' && d.verification === 'verified' && !(d.evidence ?? []).length && !INFERENTIAL.includes(d.origin))
      add(rec, 'verification.uncited', `a proposal of origin "${d.origin}" is marked verified but cites no "evidence:"`);

    // Classification inheritance: content derived from a source is at least as restricted, unless a human declassified it.
    if (rank(d.classification) >= 0) for (const id of d.derived_from ?? []) {
      const src = get(id);
      if (src && rank(src.classification) > rank(d.classification) && !d.declassified_by)
        add(rec, 'classification.inheritance', `derived from ${id} (${src.classification}) but classified ${d.classification}; raise it or cite "declassified_by:"`);
    }
    if ((d.recipients ?? []).length && config.publishable.includes(d.classification))
      add(rec, 'classification.recipients', `"recipients:" restricts who may receive it, but ${d.classification} is publishable; use a restricted classification`);
  }

  // Supersession loops, each reported once, on the record at which the loop closes. A record naming itself is lineage.self.
  const seen = new Set();
  for (const rec of records) {
    const id = rec.data.id;
    if (typeof id !== 'string' || !id || ambiguous.has(id) || seen.has(id)) continue;
    const { cycle } = search(id, ['superseded_by'], get, { seen });
    if (cycle && cycle.length > 2) add(byId.get(cycle[0]), 'lineage.cycle', `"superseded_by:" forms a loop: ${cycle.join(' -> ')}`);
  }
  return { config, records, problems };
}

/** Load and check a store. Returns { config, records, problems }; throws CrapError when it cannot run. */
export function checkRecords(crapDir) {
  return checkStore(loadStore(crapDir));
}
