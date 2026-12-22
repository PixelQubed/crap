// Shared test helpers: build a synthetic store, run the CLI, and use disposable Git repositories.
// Everything here lives under os.tmpdir(). Nothing touches the repository being tested.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { TYPES, DEFAULT_CONFIG } from '../lib/records.mjs';
import { digestOf, normaliseSection } from '../lib/binding.mjs';

const cliPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../bin/crap.mjs');

/** Throw unless `dir` exists and is strictly inside the operating system's temporary folder. */
export function assertInTmp(dir) {
  const tmp = fs.realpathSync.native(os.tmpdir());
  const real = fs.realpathSync.native(dir);
  const rel = path.relative(tmp, real);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) throw new Error('refusing to use a folder outside the temporary folder');
  return real;
}

/** Remove a temporary folder, after checking that it is one. */
export function removeTmp(dir) {
  if (!fs.existsSync(dir)) return;
  assertInTmp(dir);
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
}

// Required front matter (beyond the common fields) for each record type: valid values that any record of the type may have.
const TYPE_DEFAULTS = {
  decision: { status: 'proposed', proposed_by: ['agent'], authority: 'none' },
  proposal: { status: 'open', origin: 'inferred', verification: 'unverified' },
  challenge: { status: 'open', challenger: 'agent', challenged: 'human' },
  authority: { status: 'active', kind: 'objective', by: 'owner' },
  evidence: { status: 'current', origin: 'observed', verification: 'unverified' },
};
const COMMON_DEFAULTS = { date: '2026-12-20', classification: 'public' };
const typeByPrefix = Object.fromEntries(Object.entries(TYPES).map(([type, t]) => [t.prefix, type]));
// Keys of a record description that are not front matter.
const CONTROL = new Set(['body', 'sections', 'file', 'raw']);

export const slugify = (title) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
const idPrefix = (id) => String(id).split('-')[0];
const formatValue = (v) => (Array.isArray(v) ? `[${v.join(', ')}]` : String(v));

/**
 * Turn a compact record description into { relFile, text }.
 *
 *   type            decision | proposal | challenge | authority | evidence (or inferred from the id prefix)
 *   id, title       any value; the id is not validated, so tests can write bad ones
 *   other fields    written as front matter, after the defaults; `undefined` drops a default
 *   sections        { Problem: 'text' } replaces the text of a required section
 *   body            replaces everything after the front matter, sections included
 *   file            path relative to crap/ (default: <folder>/<id>-<slug>.md, or <id>.md without a slug)
 *   raw             the whole file, verbatim, front matter included
 *
 * `id` must be given here. makeStore() assigns ids to records that have none.
 */
export function renderRecord(spec) {
  const { body, sections = {}, file, raw, ...fields } = spec;
  const type = fields.type ?? typeByPrefix[idPrefix(fields.id)];
  const t = TYPES[type];
  if (!t) throw new Error(`cannot work out the record type of ${JSON.stringify(fields.id)}; give "type"`);
  const title = fields.title ?? `A ${type} record`;
  const { status, ...more } = TYPE_DEFAULTS[type];
  const data = { id: fields.id, type, title, status, ...COMMON_DEFAULTS, ...more, ...fields };
  const slug = slugify(String(data.title ?? ''));
  const relFile = file ?? `${t.dir}/${data.id}${slug ? `-${slug}` : ''}.md`;
  if (raw !== undefined) return { relFile, text: raw };
  const front = Object.entries(data).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}: ${formatValue(v)}`);
  const text = body ?? [`# ${data.id}: ${data.title}`, ...t.sections.map((s) => `## ${s}\n\n${sections[s] ?? 'Text.'}`)].join('\n\n');
  return { relFile, text: `---\n${front.join('\n')}\n---\n\n${text.replace(/\n*$/, '\n')}` };
}

/**
 * The "decides:" entry of an acceptance or rejection for the decision `id` whose Decision section holds `text`.
 * renderRecord() writes "Text." in every section it is not given.
 */
export const decidesEntry = (id, text = 'Text.') => `${id}@${digestOf(normaliseSection(text))}`;

/** Write one record (see renderRecord) into an existing crap/ folder. Returns its path. */
export function writeRecord(crapDir, spec) {
  const { relFile, text } = renderRecord(spec);
  const file = path.join(crapDir, relFile);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
}

/**
 * Make an empty temporary folder that is the top of a Git working tree, with an empty .git folder.
 * A command without a project argument stops its search for a store there, so it cannot see a store outside the test.
 */
export function tmpProject(prefix = 'crap-tmp-') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  fs.mkdirSync(path.join(root, '.git'));
  return root;
}

/**
 * Create a temporary project containing a crap/ store.
 *
 *   spec.config     object written to crap/config.json (default: the default configuration; null: no config file)
 *   spec.records    record descriptions, see renderRecord(); a missing id becomes the next free <PREFIX>-000n
 *   spec.files      raw files, { 'crap/piss/lane-1/x.md': 'text' }, relative to the project root
 *   options.prefix  start of the temporary folder's name
 *
 * Returns { root, crapDir, paths, cleanup }. `paths` maps each record id to its file.
 * A default record of any type passes `crap check`.
 */
export function makeStore(spec = {}, options = {}) {
  const root = tmpProject(options.prefix ?? 'crap-fixture-');
  const crapDir = path.join(root, 'crap');
  for (const t of Object.values(TYPES)) fs.mkdirSync(path.join(crapDir, t.dir), { recursive: true });
  // config.json is what makes the folder a store for a search. `config: null` leaves it out, for tests of stores made by hand.
  if (spec.config !== null) fs.writeFileSync(path.join(crapDir, 'config.json'), `${JSON.stringify(spec.config ?? DEFAULT_CONFIG, null, 2)}\n`);

  const records = spec.records ?? [];
  const used = new Set(records.map((r) => r.id).filter(Boolean));
  const next = {};
  const freeId = (type) => {
    for (;;) {
      next[type] = (next[type] ?? 0) + 1;
      const id = `${TYPES[type].prefix}-${String(next[type]).padStart(4, '0')}`;
      if (!used.has(id)) { used.add(id); return id; }
    }
  };
  const paths = {};
  for (const r of records) {
    const type = r.type ?? typeByPrefix[idPrefix(r.id)];
    const id = r.id ?? freeId(type);
    paths[id] = writeRecord(crapDir, { ...r, id, type });
  }
  for (const [rel, text] of Object.entries(spec.files ?? {})) {
    const file = path.join(root, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  }
  return { root, crapDir, paths, cleanup: () => removeTmp(root) };
}

/** Run the CLI without a shell. Returns { status, stdout, stderr }; `cwd` defaults to the current folder. */
export function runCrap(args, { cwd = process.cwd(), input } = {}) {
  const r = spawnSync(process.execPath, [cliPath, ...args], { cwd, input, encoding: 'utf8' });
  if (r.error) throw r.error;
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

/**
 * Make `root` (a folder inside os.tmpdir()) a Git repository with a synthetic identity.
 * Every command is pinned to `root` and ignores the user's own Git configuration and hooks.
 *
 * Returns { git(...args), commit(message), branch(name), checkout(name), merge(name), write(rel, text) },
 * each Git method giving { status, stdout, stderr }.
 *   commit    stages everything and commits (an empty commit is allowed)
 *   branch    creates a branch at the current commit without switching to it
 *   merge     merges `name` into the current branch, always with a merge commit
 */
export function gitFixture(root) {
  const dir = assertInTmp(root);
  const gitDir = path.join(dir, '.git');
  fs.mkdirSync(gitDir, { recursive: true });
  const emptyConfig = path.join(gitDir, 'fixture-config');
  fs.writeFileSync(emptyConfig, '');
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  Object.assign(env, { GIT_DIR: gitDir, GIT_WORK_TREE: dir, GIT_CONFIG_GLOBAL: emptyConfig, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' });
  const git = (...args) => {
    const r = spawnSync('git', args, { cwd: dir, env, encoding: 'utf8' });
    if (r.error) throw r.error;
    return { status: r.status, stdout: r.stdout, stderr: r.stderr };
  };
  const must = (r) => { if (r.status !== 0) throw new Error(`git failed: ${r.stderr || r.stdout}`); return r; };
  must(git('init', '-q', '-b', 'main'));
  for (const [k, v] of [['user.name', 'Fixture Owner'], ['user.email', 'owner@localhost'], ['core.autocrlf', 'false'], ['commit.gpgsign', 'false']])
    must(git('config', k, v));
  return {
    git,
    commit: (message) => { must(git('add', '-A')); return git('commit', '-q', '--allow-empty', '-m', message); },
    branch: (name) => git('branch', name),
    checkout: (name) => git('checkout', '-q', name),
    merge: (name) => git('merge', '--no-ff', '--no-edit', name),
    write: (rel, text) => { const file = path.join(dir, rel); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); },
  };
}
