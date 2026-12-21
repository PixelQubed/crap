#!/usr/bin/env node
// crap: the CRAP record tool. Namespaced, so it never shadows another command.
//   crap init    [project] [--nested] [--json]             create the store: crap/ with config.json and the type folders
//   crap check   [project] [--links] [--all] [--json]     validate records (and, with --links, every Markdown link;
//                [--strict]                               with --all, the stores below the project as well)
//   crap new     <type> "<title>" [project]                create a record with a fresh, branch-independent id
//                [--classification c] [--by human|agent]   (see "Creating records" in docs/cli.md)
//   crap list    [type] [project] [--status s]             one line per record
//   crap inspect <id> [project]                            one record's front matter, and what refers to it
//   crap accept  <decision> [project] [--json]             print the "decides:" line that binds a SIGH acceptance,
//                                                          rejection or review to the decision's current Decision
//                                                          section; it writes nothing and accepts nothing
//   crap version                                           the tool's version (also --version)
// Without a project, check, new, list, inspect and accept find the store by walking up from the current folder, to the
// repository root; init uses the current folder.
// Exit 0 when clean or with warnings only, 1 when errors were found (or warnings, with --strict),
// 2 when the command cannot run. Problem codes are listed in docs/cli.md.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { findStore, nestedStores, packageRoot, loadConfig, loadStore, checkStore, edges, decisionDigest, diagnostic, CrapError } from '../lib/records.mjs';
import { checkLinks } from '../lib/links.mjs';
import { formatFrontMatter } from '../lib/frontmatter.mjs';
import { escapeUnsafe, escapeJson } from '../lib/text.mjs';
import { prepareRecord, writeNew } from '../lib/writer.mjs';
import { initStore } from '../lib/init.mjs';

const ALIASES = new Map(Object.entries({ crap: 'decision', decision: 'decision', piss: 'proposal', proposal: 'proposal', snitch: 'challenge', challenge: 'challenge', sigh: 'authority', authority: 'authority', evidence: 'evidence', ev: 'evidence' }));
const die = (msg, code = 'usage') => { throw new CrapError(code, msg); };
// A path relative to the current folder, which is "." itself, so that no message prints a machine path.
const rel = (f) => path.relative(process.cwd(), f) || '.';
const slash = (f) => f.split(path.sep).join('/');

// The options each command accepts. Anything else, or a value option without a value, stops the command.
// Values are given as "--name value" or "--name=value"; "--" ends the options.
const COMMON = { json: { type: 'boolean' }, strict: { type: 'boolean' } };
const OPTIONS = new Map(Object.entries({
  init: { json: COMMON.json, nested: { type: 'boolean' } },
  version: { json: COMMON.json },
  check: { ...COMMON, links: { type: 'boolean' }, all: { type: 'boolean' } },
  new: { ...COMMON, by: { type: 'string' }, classification: { type: 'string' } },
  list: { ...COMMON, status: { type: 'string' } },
  inspect: COMMON,
  accept: COMMON,
}));
const argv = process.argv.slice(2);
// Known before parsing, so that a command line that cannot be parsed is still reported as JSON.
let values = { json: argv.slice(0, argv.includes('--') ? argv.indexOf('--') : undefined).includes('--json') };
let positional = [];

function parseCommandLine() {
  // The command is the first positional argument, found with every option known; its own options are then enforced.
  const all = Object.assign({}, ...OPTIONS.values());
  const [name] = parseArgs({ args: argv, options: all, strict: false, allowPositionals: true }).positionals;
  try {
    ({ values, positionals: positional } = parseArgs({ args: argv, options: OPTIONS.get(name) ?? COMMON, strict: true, allowPositionals: true }));
  } catch (e) {
    const option = (/'([^']+)'/.exec(e.message)?.[1] ?? '').replace(/ <value>$/, '');
    const where = OPTIONS.has(name) ? ` for "crap ${name}"` : '';
    if (e.code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION') die(`unknown option "${option}"${where}; put a title or project that starts with "-" after "--"`);
    if (/does not take an argument/.test(e.message)) die(`${option} does not take a value`);
    if (/ambiguous/.test(e.message)) die(`${option} needs a value; write ${option}=<value> for a value that starts with "-"`);
    if (e.code === 'ERR_PARSE_ARGS_INVALID_OPTION_VALUE') die(`${option} needs a value`);
    throw e;
  }
}

const today = () => new Date().toISOString().slice(0, 10);

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
// Human output escapes control and bidirectional characters, so a record cannot disguise what the terminal shows.
const formatProblem = (p) => escapeUnsafe(`  ${rel(p.file)}${p.line ? `:${p.line}` : ''}  ${p.severity === 'warning' ? 'warning: ' : ''}${p.message} [${p.code}]`);
// Errors fail a command; warnings fail it only with --strict.
const failed = (problems) => problems.some((p) => p.severity === 'error' || values.strict);

/**
 * The store a command works on, which it cannot run without. With a project argument that is the project itself, if it is a
 * store, or its crap/ folder; otherwise the nearest store found by walking up from the current folder. No command creates one.
 */
function storeDir(project) {
  const crapDir = findStore(project);
  if (!crapDir) die(project === undefined
    ? `no crap/ folder in ${rel(process.cwd())} or above it; create one with "crap init"`
    : `no crap/ folder in ${rel(path.resolve(project))}; create one with "crap init"`, 'store.missing');
  return crapDir;
}

/** Load a store for list and inspect, reporting unreadable and unrecognised files on stderr. */
function loadForReading(project) {
  const store = loadStore(storeDir(project));
  for (const p of store.diagnostics) console.error(formatProblem(p));
  if (failed(store.diagnostics)) process.exitCode = 1;
  return store;
}

function cmdCheck(project) {
  const crapDir = storeDir(project);
  const projectDir = path.dirname(crapDir);
  // Other stores below the project are not read by this check unless --all is given, and each unread one is said so.
  const others = nestedStores(projectDir, crapDir);
  const dirs = values.all ? [crapDir, ...others] : [crapDir];
  const stores = dirs.map((dir) => loadStore(dir));
  const problems = [], texts = new Map();
  let records = 0;
  for (const store of stores) {
    const checked = checkStore(store);
    records += checked.records.length;
    problems.push(...checked.problems);
    for (const [file, text] of store.texts) texts.set(file, text);
  }
  const nested = values.all ? [] : others.map((dir) =>
    diagnostic('store.nested', dir, `another store, which this check does not read; check it with "crap check ${slash(rel(path.dirname(dir)))}" or use --all`));
  // Records' own links always; with --links, every Markdown file in the project. Files already read are not read again.
  // Without --links, the links of each store's own records are still checked.
  const linkProblems = values.links
    ? checkLinks(projectDir, { texts })
    : dirs.flatMap((dir) => checkLinks(dir, { texts }));
  const all = [...problems, ...nested, ...linkProblems];
  const errors = all.filter((p) => p.severity === 'error').length;
  const warnings = all.length - errors;
  if (values.json) console.log(escapeJson(JSON.stringify({ records, problems: all.map((p) => ({ ...p, file: slash(rel(p.file)) })), errors, warnings }, null, 1)));
  else {
    for (const p of all) console.log(formatProblem(p));
    console.log(all.length ? `crap check: ${plural(errors, 'error')}, ${plural(warnings, 'warning')} in ${records} records` : `crap check: ${records} records, no problems${values.links ? ', all links resolve' : ''}`);
  }
  process.exitCode = failed(all) ? 1 : 0;
}

// Windows tools that do not use long-path support cannot open a path longer than this.
const WINDOWS_MAX_PATH = 259;

function cmdNew(kind, title, project) {
  const type = ALIASES.get(kind);
  if (!type || title === undefined) die('usage: crap new <crap|piss|snitch|sigh|evidence> "<title>" [project] [--classification <name>] [--by human|agent]');
  // The store must already exist: "new" creates a record, and only a missing type folder inside a store.
  const crapDir = storeDir(project);
  // Nothing is written until the record has been checked in memory.
  const { id, file, text } = prepareRecord({
    type, title, crapDir, date: today(),
    config: loadConfig(crapDir),
    classification: values.classification,
    by: values.by,
  });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const leftover = writeNew(file, text, id);
  if (leftover) console.error(escapeUnsafe(`crap: warning: the record was created, but its temporary file ${rel(leftover)} could not be removed; delete it`));
  if (process.platform === 'win32' && path.resolve(file).length > WINDOWS_MAX_PATH)
    console.error(`crap: warning: the new record's path is ${path.resolve(file).length} characters long; some Windows tools cannot open paths longer than ${WINDOWS_MAX_PATH} characters`);
  console.log(rel(file));
}

function cmdInit(project = '.') {
  const { crapDir, created } = initStore(project, { nested: values.nested, show: rel });
  if (values.json) console.log(escapeJson(JSON.stringify({ store: slash(rel(crapDir)), created: created.map((c) => `${slash(rel(crapDir))}/${c}`) }, null, 1)));
  else console.log(rel(crapDir));
}

const version = () => JSON.parse(fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf8')).version;
function cmdVersion() {
  console.log(values.json ? JSON.stringify({ version: version() }) : version());
}

// Front-matter values as text, so a wrongly typed field is shown rather than crashing the listing.
const show = (v) => (v === undefined ? '?' : Array.isArray(v) ? `[${v.join(', ')}]` : String(v));

function cmdList(a, b) {
  const type = ALIASES.get(a);
  const project = type ? b : a;
  const { records } = loadForReading(project);
  const status = values.status;
  const width = records.reduce((n, r) => Math.max(n, show(r.data.id).length), 12);
  for (const r of records) {
    if (type && r.folderType !== type) continue;
    if (status && r.data.status !== status) continue;
    console.log(escapeUnsafe(`${show(r.data.id).padEnd(width)} ${show(r.data.status).padEnd(11)} ${show(r.data.classification).padEnd(12)} ${r.data.title === undefined ? r.name : show(r.data.title)}`));
  }
}

function cmdInspect(id, project) {
  if (!id) die('usage: crap inspect <id> [project]');
  const { records, byId, ambiguous } = loadForReading(project);
  if (ambiguous.has(id)) die(`ambiguous id ${id}: ${records.filter((r) => r.data.id === id).map((r) => rel(r.file)).join(', ')}`);
  const rec = byId.get(id);
  if (!rec) die(`no record ${id}`);
  console.log(escapeUnsafe(rel(rec.file)));
  // The front matter as written by the same formatter as "crap new", so it reads back as the same values.
  console.log(formatFrontMatter(rec.data).split('\n').map(escapeUnsafe).join('\n'));
  // Only reference fields count: a title or a name that happens to equal the id is not a reference.
  const inbound = records.filter((r) => r !== rec && [...edges(r.data)].some((e) => e.target === id));
  if (inbound.length) console.log(escapeUnsafe(`referenced by: ${inbound.map((r) => r.data.id).join(', ')}`));
}

/**
 * Make sure this process cannot write a file, for "crap accept". Under Node's permission model with read access only, it
 * can run: returns true. Otherwise the command is run again in a child process under that model, whose exit code this
 * process takes, and returns false. NODE_OPTIONS is not passed on, so it cannot grant the child write access.
 */
function readOnly() {
  if (process.permission) {
    if (process.permission.has('fs.write')) die('crap accept must run without write access to files; remove --allow-fs-write', 'runtime.unsupported');
    return true;
  }
  const flag = ['--permission', '--experimental-permission'].find((f) => process.allowedNodeEnvironmentFlags.has(f));
  if (!flag) die(`crap accept needs the permission model of Node.js ${process.version.startsWith('v22.') ? '22.13' : '22'} or later, so that it cannot write files`, 'runtime.unsupported');
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== 'NODE_OPTIONS'));
  const r = spawnSync(process.execPath, [flag, '--allow-fs-read=*', '--no-warnings', fileURLToPath(import.meta.url), ...argv], { stdio: 'inherit', env });
  if (r.error) throw r.error;
  process.exitCode = r.status ?? 2;
  return false;
}

const ACCEPT_NOTE = 'This line goes in the front matter of the SIGH acceptance, rejection or review that quotes the human\'s own words. crap accept writes nothing and accepts nothing. A decision, override or delegation names the decision by its ID alone.';

function cmdAccept(id, project) {
  if (!id) die('usage: crap accept <decision> [project] [--json]');
  if (!readOnly()) return;
  const { records, byId, ambiguous } = loadForReading(project);
  if (ambiguous.has(id)) die(`ambiguous id ${id}: ${records.filter((r) => r.data.id === id).map((r) => rel(r.file)).join(', ')}`);
  const rec = byId.get(id);
  if (!rec) die(`no record ${id}`);
  if (rec.data.type !== 'decision') die(`${id} is not a decision; only a decision is accepted or rejected`);
  const { digest, problem } = decisionDigest(rec.body);
  if (problem) die(`${id} ${problem}; nothing can be bound to it`);
  const entry = `${id}@${digest}`;
  const line = `decides: [${entry}]`;
  if (values.json) console.log(escapeJson(JSON.stringify({ id, digest, decides: entry, line, note: ACCEPT_NOTE }, null, 1)));
  else {
    console.log(escapeUnsafe(line));
    console.error(ACCEPT_NOTE);
  }
}

const help = () => {
  // The comment at the top of this file, up to its first line that is not a comment.
  const lines = fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1);
  console.log(lines.slice(0, lines.findIndex((l) => !l.startsWith('//'))).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
};

try {
  // The one option that is a command: "crap --version" on its own.
  if (argv.length === 1 && argv[0] === '--version') { cmdVersion(); process.exit(); }
  parseCommandLine();
  const [command, ...rest] = positional;
  switch (command) {
    case 'init': cmdInit(rest[0]); break;
    case 'version': cmdVersion(); break;
    case 'check': cmdCheck(rest[0]); break;
    case 'new': cmdNew(rest[0], rest[1], rest[2]); break;
    case 'list': cmdList(rest[0], rest[1]); break;
    case 'inspect': cmdInspect(rest[0], rest[1]); break;
    case 'accept': cmdAccept(rest[0], rest[1]); break;
    case undefined: case 'help': help(); break;
    default: die(`unknown command "${command}"; try "crap help"`);
  }
} catch (e) {
  // One handler for everything that stops a command: a message, never a stack trace, and exit 2.
  const known = e instanceof CrapError;
  const code = known ? e.code : 'internal';
  const file = known && e.file ? rel(e.file) : undefined;
  const message = known ? e.reason : String(e?.message ?? e);
  if (values.json) console.log(escapeJson(JSON.stringify({ error: { code, ...(file ? { file: slash(file) } : {}), message } }, null, 1)));
  else console.error(escapeUnsafe(`crap: ${file ? `${file}: ` : ''}${message}`));
  process.exitCode = 2;
}
