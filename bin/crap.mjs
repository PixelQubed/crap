#!/usr/bin/env node
// crap: the CRAP record tool. Namespaced, so it never shadows another command.
//   crap check   [project] [--links] [--json] [--strict]  validate records (and, with --links, every Markdown link)
//   crap new     <type> "<title>" [project]                create a record with a fresh, branch-independent id
//   crap list    [type] [project] [--status s]             one line per record
//   crap inspect <id> [project]                            one record's front matter, and what refers to it
// Exit 0 when clean or with warnings only, 1 when errors were found (or warnings, with --strict),
// 2 when the command cannot run. Problem codes are listed in docs/cli.md.
import fs from 'node:fs';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { TYPES, packageRoot, resolveCrapDir, loadStore, checkStore, edges, CrapError } from '../lib/records.mjs';
import { checkLinks } from '../lib/links.mjs';
import { formatFrontMatter } from '../lib/frontmatter.mjs';

const ALIASES = { crap: 'decision', decision: 'decision', piss: 'proposal', proposal: 'proposal', snitch: 'challenge', challenge: 'challenge', sigh: 'authority', authority: 'authority', evidence: 'evidence', ev: 'evidence' };
const argv = process.argv.slice(2);
const flags = new Set(argv.filter((a) => a.startsWith('--') && !a.includes('=')));
const opt = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
const positional = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--status');
const die = (msg, code = 'usage') => { throw new CrapError(code, msg); };
const rel = (f) => path.relative(process.cwd(), f) || f;
const slash = (f) => f.split(path.sep).join('/');

const [command, ...rest] = positional;
const today = () => new Date().toISOString().slice(0, 10);

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const formatProblem = (p) => `  ${rel(p.file)}${p.line ? `:${p.line}` : ''}  ${p.severity === 'warning' ? 'warning: ' : ''}${p.message} [${p.code}]`;
// Errors fail a command; warnings fail it only with --strict.
const failed = (problems) => problems.some((p) => p.severity === 'error' || flags.has('--strict'));

/** The crap/ folder of a project; a command cannot run without one. */
function storeDir(project) {
  const root = path.resolve(project);
  const crapDir = resolveCrapDir(root);
  if (!fs.existsSync(crapDir)) die(`no crap/ folder in ${rel(root)}; create one with "crap new"`, 'store.missing');
  return crapDir;
}

/** Load a store for list and inspect, reporting unreadable and unrecognised files on stderr. */
function loadForReading(project) {
  const store = loadStore(storeDir(project));
  for (const p of store.diagnostics) console.error(formatProblem(p));
  if (failed(store.diagnostics)) process.exitCode = 1;
  return store;
}

function cmdCheck(project = '.') {
  const crapDir = storeDir(project);
  const store = loadStore(crapDir);
  const { records, problems } = checkStore(store);
  // Records' own links always; with --links, every Markdown file in the project. Files already read are not read again.
  const linkProblems = checkLinks(flags.has('--links') ? path.dirname(crapDir) : crapDir, { texts: store.texts });
  const all = [...problems, ...linkProblems];
  const errors = all.filter((p) => p.severity === 'error').length;
  const warnings = all.length - errors;
  if (flags.has('--json')) console.log(JSON.stringify({ records: records.length, problems: all.map((p) => ({ ...p, file: slash(rel(p.file)) })), errors, warnings }, null, 1));
  else {
    for (const p of all) console.log(formatProblem(p));
    console.log(all.length ? `crap check: ${plural(errors, 'error')}, ${plural(warnings, 'warning')} in ${records.length} records` : `crap check: ${records.length} records, no problems${flags.has('--links') ? ', all links resolve' : ''}`);
  }
  process.exitCode = failed(all) ? 1 : 0;
}

function cmdNew(kind, title, project = '.') {
  const type = ALIASES[kind];
  if (!type || !title) die('usage: crap new <crap|piss|snitch|sigh|evidence> "<title>" [project]');
  const crapDir = resolveCrapDir(project);
  const t = TYPES[type];
  const dir = path.join(crapDir, t.dir);
  // Independent branches cannot see each other's counters or locks. Use a fresh
  // 96-bit value even when two lanes use the same title at the same time.
  const id = `${t.prefix}-R${randomBytes(12).toString('hex')}`;
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
  const file = path.join(dir, `${id}-${slug}.md`);
  const template = fs.readFileSync(path.join(packageRoot, 'templates', `${t.dir === 'decisions' ? 'decision' : t.dir}.md`), 'utf8');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, template.replaceAll('{{id}}', id).replaceAll('{{title}}', title.replace(/\n/g, ' ')).replaceAll('{{date}}', today()), { flag: 'wx' });
  console.log(rel(file));
}

// Front-matter values as text, so a wrongly typed field is shown rather than crashing the listing.
const show = (v) => (v === undefined ? '?' : Array.isArray(v) ? `[${v.join(', ')}]` : String(v));

function cmdList(a, b) {
  const type = ALIASES[a];
  const project = type ? b : a;
  const { records } = loadForReading(project ?? '.');
  const status = opt('--status');
  const width = records.reduce((n, r) => Math.max(n, show(r.data.id).length), 12);
  for (const r of records) {
    if (type && r.folderType !== type) continue;
    if (status && r.data.status !== status) continue;
    console.log(`${show(r.data.id).padEnd(width)} ${show(r.data.status).padEnd(11)} ${show(r.data.classification).padEnd(12)} ${r.data.title === undefined ? r.name : show(r.data.title)}`);
  }
}

function cmdInspect(id, project = '.') {
  if (!id) die('usage: crap inspect <id> [project]');
  const { records, byId, ambiguous } = loadForReading(project);
  if (ambiguous.has(id)) die(`ambiguous id ${id}: ${records.filter((r) => r.data.id === id).map((r) => rel(r.file)).join(', ')}`);
  const rec = byId.get(id);
  if (!rec) die(`no record ${id}`);
  console.log(rel(rec.file));
  console.log(formatFrontMatter(rec.data));
  // Only reference fields count: a title or a name that happens to equal the id is not a reference.
  const inbound = records.filter((r) => r !== rec && [...edges(r.data)].some((e) => e.target === id));
  if (inbound.length) console.log(`referenced by: ${inbound.map((r) => r.data.id).join(', ')}`);
}

const help = () => console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 8).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));

try {
  switch (command) {
    case 'check': cmdCheck(rest[0]); break;
    case 'new': cmdNew(rest[0], rest[1], rest[2]); break;
    case 'list': cmdList(rest[0], rest[1]); break;
    case 'inspect': cmdInspect(rest[0], rest[1]); break;
    case undefined: case 'help': help(); break;
    default: die(`unknown command "${command}"; try "crap help"`);
  }
} catch (e) {
  // One handler for everything that stops a command: a message, never a stack trace, and exit 2.
  const known = e instanceof CrapError;
  const code = known ? e.code : 'internal';
  const file = known && e.file ? rel(e.file) : undefined;
  const message = known ? e.reason : String(e?.message ?? e);
  if (flags.has('--json')) console.log(JSON.stringify({ error: { code, ...(file ? { file: slash(file) } : {}), message } }, null, 1));
  else console.error(`crap: ${file ? `${file}: ` : ''}${message}`);
  process.exitCode = 2;
}
