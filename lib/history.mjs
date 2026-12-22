// What changed since a revision: `crap check --since <rev>`. The stores at <rev> are read with Git, using
// `git ls-tree -r --name-only -z <rev>` for the file names and `git cat-file --batch` for the contents of the
// record files, and compared with the stores on disk. Resolving the revision and finding the repository use
// `git rev-parse`, which reads no content. docs/spec/governance.md#history and docs/cli.md#checking-history describe the rules.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseRecord, parseAsEarlier } from './frontmatter.mjs';
import { diagnostic, CrapError, pathKey } from './diagnostics.mjs';
import { TYPES, parseConfig, packageRoot } from './records.mjs';
import { decisionDigest, decidesEntry, decidesOf, normaliseSection, sectionText } from './binding.mjs';

/**
 * The statuses each status may move to, per record type, apart from staying as it is. A move that is not listed, such as
 * accepted to proposed, superseded to accepted, revoked to active or withdrawn to current, is history.status.
 * A status that is not in a type's table is not judged here; the schema reports it.
 */
export const TRANSITIONS = {
  decision: { proposed: ['accepted', 'rejected', 'superseded'], accepted: ['superseded'], rejected: ['superseded'], superseded: [] },
  proposal: {
    open: ['accepted', 'rejected', 'deferred', 'promoted', 'superseded'],
    deferred: ['open', 'accepted', 'rejected', 'promoted', 'superseded'],
    accepted: ['promoted', 'superseded'],
    rejected: ['superseded'],
    promoted: ['superseded'],
    superseded: [],
  },
  challenge: { open: ['resolved'], resolved: [] },
  authority: { active: ['superseded', 'revoked'], superseded: ['revoked'], revoked: [] },
  evidence: { current: ['superseded', 'withdrawn'], superseded: ['withdrawn'], withdrawn: [] },
};

const DECIDED = ['accepted', 'rejected'];
// A decision whose text was decided, or that was replaced after it was: its Decision text and "authority:" are not rewritten.
const AUTHORISED = ['accepted', 'rejected', 'superseded'];
// The fields of a SIGH record that carry its authority: once set, they do not change. A value going from absent to set is
// a normal step in its life, such as being superseded.
const FROZEN_SIGH_FIELDS = ['by', 'date', 'revocation', 'revoked_by', 'superseded_by'];
const an = (word) => `${/^[aeiou]/.test(word) ? 'an' : 'a'} ${word}`;
const typeOf = (rec) => rec.data.type ?? rec.folderType;
const unavailable = (reason) => new CrapError('history.unavailable', reason);
const MORE_HISTORY = 'fetch more history (git fetch --deepen=<n>, or git fetch --unshallow), then check again';
const slash = (p) => p.split(path.sep).join('/');

// The variables that choose which repository Git reads. An inherited one, such as GIT_DIR set by a hook, would make the tool
// read another repository than the project's.
const REPOSITORY_VARIABLES = new Set(['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_COMMON_DIR', 'GIT_NAMESPACE', 'GIT_CEILING_DIRECTORIES', 'GIT_DISCOVERY_ACROSS_FILESYSTEM']);

function gitEnvironment() {
  const env = {};
  for (const [k, v] of Object.entries(process.env)) if (!REPOSITORY_VARIABLES.has(k.toUpperCase())) env[k] = v;
  return { ...env, GIT_TERMINAL_PROMPT: '0', NoDefaultCurrentDirectoryInExePath: '1' };
}

/**
 * Run `git -C <dir> <args>` without a shell. Returns { status, stdout } with stdout as a Buffer. Throws history.unavailable
 * when Git cannot be run. Git is started from this package's own folder, never from the project or the store, so that on
 * Windows a git.exe, git.cmd or git.bat planted in the project is not run in place of Git.
 */
function git(dir, args, input) {
  // Windows looks in the current folder first; the child's own environment is not the only one libuv reads.
  process.env.NoDefaultCurrentDirectoryInExePath = '1';
  const r = spawnSync('git', ['-C', dir, ...args], { cwd: packageRoot, input, env: gitEnvironment(), maxBuffer: 1024 * 1024 * 1024 });
  if (r.error) throw unavailable(r.error.code === 'ENOENT' ? 'git is not installed, or is not on the PATH, and --since reads history with it' : `git could not be run (${r.error.code ?? r.error.message})`);
  return { status: r.status, stdout: r.stdout };
}
const text = (r) => r.stdout.toString('utf8');

/**
 * The commit `rev` names, as { rev, commit }, for the project folder `projectDir`. Throws usage for a missing or option-like
 * revision, and history.unavailable when the folder is not in a Git working tree, the revision is not a commit here, or
 * the clone is shallow and lacks it.
 */
export function resolveSince(projectDir, rev) {
  if (typeof rev !== 'string' || rev === '' || rev.startsWith('-')) throw new CrapError('usage', '--since needs a revision, such as --since origin/main');
  const inside = git(projectDir, ['rev-parse', '--is-inside-work-tree']);
  if (inside.status !== 0 || text(inside).trim() !== 'true') throw unavailable('--since needs the project to be in a Git repository, and it is not');
  const found = git(projectDir, ['rev-parse', '--verify', '--quiet', `${rev}^{commit}`]);
  const commit = text(found).trim();
  if (found.status !== 0 || !/^[0-9a-f]{40,64}$/.test(commit)) {
    const shallow = text(git(projectDir, ['rev-parse', '--is-shallow-repository'])).trim() === 'true';
    throw unavailable(shallow
      ? `"${rev}" is not a commit in this shallow clone; ${MORE_HISTORY}`
      : `"${rev}" is not a commit in this repository; check the name, and fetch the branch first if it is a remote one`);
  }
  return { rev, commit };
}

/** The top of the working tree that contains `dir`, as one real path. */
function topLevel(dir) {
  const r = git(dir, ['rev-parse', '--show-toplevel']);
  if (r.status !== 0) throw unavailable('--since needs the store to be in a Git repository, and it is not');
  return pathKey(fs.realpathSync.native(text(r).trim()));
}

const incomplete = (rev, what) => unavailable(`cannot read ${what} at "${rev}"; the history may be incomplete: ${MORE_HISTORY}`);

/** Every file of the project at the commit, as paths relative to the project folder, with "/". */
function filesAt(projectDir, { rev, commit }) {
  const r = git(projectDir, ['ls-tree', '-r', '--name-only', '-z', commit, '--', '.']);
  if (r.status !== 0) throw incomplete(rev, 'the project');
  return text(r).split('\0').filter((n) => n && !n.includes('\n')).sort();
}

/**
 * The stores in a list of files: the folders named "crap" that hold config.json, as paths relative to the project. Folders
 * below node_modules or .git, and stores inside another store, are left out, as nestedStores() leaves them out.
 */
function storesIn(files) {
  const dirs = files.filter((f) => /(^|\/)crap\/config\.json$/.test(f)).map((f) => f.slice(0, -'/config.json'.length))
    .filter((d) => !d.split('/').some((s) => s === 'node_modules' || s === '.git'));
  return dirs.filter((d) => !dirs.some((o) => o !== d && d.startsWith(`${o}/`)));
}

/** The contents of the files at the commit, by path, read in one Git process. */
function readBlobs(projectDir, { rev, commit }, paths) {
  const out = new Map();
  if (!paths.length) return out;
  const r = git(projectDir, ['cat-file', '--batch'], paths.map((p) => `${commit}:./${p}\n`).join(''));
  if (r.status !== 0) throw incomplete(rev, 'the store');
  const buf = r.stdout;
  let pos = 0;
  for (const p of paths) {
    const end = buf.indexOf(10, pos);
    const header = end < 0 ? null : /^[0-9a-f]+ blob (\d+)$/.exec(buf.toString('utf8', pos, end));
    if (!header) throw incomplete(rev, p);
    const size = Number(header[1]);
    out.set(p, buf.toString('utf8', end + 1, end + 1 + size));
    pos = end + 1 + size + 1;
  }
  return out;
}

const RECORD_FILE = new RegExp(`^(${Object.values(TYPES).map((t) => t.dir).join('|')})/[^/]+\\.md$`);
const typeByDir = new Map(Object.entries(TYPES).map(([type, t]) => [t.dir, type]));

/**
 * The store whose folder is `relDir`, relative to the project, as it was at the commit: { relDir, dir, found, config, records,
 * byId, ambiguous, unreadable }. `files` is the project's file list at the commit. `found` is false when the store had no
 * files then. Records are read with the same parser as the store on disk, and a record that it cannot read is read as
 * earlier versions of CRAP read it, which a revision made with them may need. A file that neither reads is listed in
 * `unreadable`, as { file, rel }, so that it is reported rather than taken for a record that did not exist. Each record is
 * { file, rel, folderType, data, body }, where `file` is where it would be on disk now.
 */
export function readStoreAt(projectDir, since, files, relDir) {
  const prefix = `${relDir}/`;
  const own = files.filter((f) => f.startsWith(prefix)).map((f) => f.slice(prefix.length));
  const names = own.filter((n) => RECORD_FILE.test(n));
  const wanted = own.includes('config.json') ? ['config.json', ...names] : names;
  const blobs = readBlobs(projectDir, since, wanted.map((n) => prefix + n));
  let config = null;
  if (own.includes('config.json')) {
    try { config = parseConfig(blobs.get(`${prefix}config.json`)); } catch (e) { if (!(e instanceof CrapError)) throw e; }
  } else if (own.length) config = parseConfig('{}');
  const dir = path.join(projectDir, ...relDir.split('/'));
  const records = [], byId = new Map(), ambiguous = new Set(), unreadable = [];
  for (const rel of names) {
    const file = path.join(dir, ...rel.split('/'));
    let parsed;
    try {
      parsed = parseRecord(blobs.get(prefix + rel));
    } catch {
      try { parsed = parseAsEarlier(blobs.get(prefix + rel)); } catch { unreadable.push({ file, rel }); continue; }
    }
    const rec = { file, rel, folderType: typeByDir.get(rel.split('/')[0]), data: parsed.data, body: parsed.body };
    records.push(rec);
    const id = rec.data.id;
    if (typeof id !== 'string' || !id) continue;
    if (byId.has(id) || ambiguous.has(id)) { ambiguous.add(id); byId.delete(id); } else byId.set(id, rec);
  }
  return { relDir, dir, found: own.length > 0, config, records, byId, ambiguous, unreadable };
}

// Words of three or more letters or digits, without the commonest English ones, to tell a retitled record from another.
const STOP = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'are', 'not']);
const wordsOf = (title) => new Set((String(title ?? '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => [...w].length >= 3 && !STOP.has(w)));
/** Whether two titles share a word. A title with no such word cannot show a difference, so it counts as sharing. */
function titlesShare(a, b) {
  const x = wordsOf(a), y = wordsOf(b);
  return x.size === 0 || y.size === 0 || [...x].some((w) => y.has(w));
}

const entriesOf = (data) => (Array.isArray(data.decides) ? data.decides.filter((e) => typeof e === 'string' && e !== '') : []);
const shorten = (entry) => entry.replace(/(@sha256:[0-9a-f]{12})[0-9a-f]+/, '$1...');
const shown = (v) => (v === undefined ? 'nothing' : `"${v}"`);

/**
 * Whether `s`, a SIGH record added since the revision, decides the decision `id` with Decision digest `digest`: an active
 * decision or override that names it, or an active acceptance (not of a rejected decision), rejection (not of an accepted one)
 * or review that names it with that digest. `outcome` is the decision's status, accepted or rejected, when it is known.
 */
function decides(s, id, outcome, digest) {
  const d = s.data;
  if (d.status !== 'active') return false;
  const entry = decidesOf(d).find((e) => e.id === id);
  if (!entry) return false;
  if (['decision', 'override'].includes(d.kind)) return true;
  if (d.kind === 'acceptance' && outcome === 'rejected') return false;
  if (d.kind === 'rejection' && outcome === 'accepted') return false;
  return ['acceptance', 'rejection', 'review'].includes(d.kind) && digest !== undefined && entry.digest === digest;
}

/**
 * Whether adding `decides:` to the SIGH record `id` is the migration to the binding of approvals, not an edit: it had none
 * at the revision, and each entry names a decision that was accepted, rejected or superseded then, whose "authority:" named
 * this record, with, if it has a digest, the digest of that decision's Decision section then.
 */
function isMigration(id, before, after, old) {
  if (before.length > 0) return false;
  return after.every((raw) => {
    const e = decidesEntry(raw);
    const target = old.byId.get(e.id);
    if (!target || typeOf(target) !== 'decision' || !AUTHORISED.includes(target.data.status) || target.data.authority !== id) return false;
    return !e.digest || decisionDigest(target.body).digest === e.digest;
  });
}

/**
 * Compare the store `old`, as readStoreAt() read it, with the loaded store `now`. Options:
 *   crapDir, rev    the store's folder, and the revision as given
 *   added           the SIGH records added since the revision (default: those of `now` that `old` lacks)
 *   elsewhere(id)   the current record with that ID in another store, for a record that moved there
 *   oldElsewhere(id)  the record with that ID at the revision in another store
 *   onRemoved(rec)  called for each old record with no current record (default: a history.removed warning)
 * Returns { problems, notes }: the history.* errors and warnings, and the history.accepted notes, which never fail a check.
 */
export function compareStores(old, now, { crapDir, rev, added, elsewhere = () => undefined, oldElsewhere = () => undefined, onRemoved }) {
  const problems = [], notes = [];
  const format = now.config?.format;
  const add = (code, rec, message) => problems.push(diagnostic(code, rec.file, message, { id: rec.data.id, format }));
  // A record whose file could not be read at the revision may have existed then, so it is not taken for an added one.
  const unread = new Set((old.unreadable ?? []).map((u) => pathKey(u.file)));
  added ??= now.records.filter((r) => typeOf(r) === 'authority' && typeof r.data.id === 'string' && !old.byId.has(r.data.id) && !old.ambiguous.has(r.data.id) && !unread.has(pathKey(r.file)));
  for (const u of old.unreadable ?? [])
    problems.push(diagnostic('history.unreadable', u.file, `${u.rel} at ${rev} cannot be read, by this version or by earlier ones, so it was not compared; what it held then is not checked`, { format }));
  onRemoved ??= (o) => problems.push(diagnostic('history.removed', o.file, `${o.data.id} existed at ${rev} as ${o.rel}, and is gone; records are not deleted to change history, so restore it, or supersede it with a new record`, { id: o.data.id, format }));
  const recent = (id) => !old.byId.has(id) && !old.ambiguous.has(id) && !oldElsewhere(id);
  const reused = new Set();

  for (const o of old.records) {
    const id = o.data.id;
    if (typeof id !== 'string' || !id || old.ambiguous.has(id) || now.ambiguous.has(id)) continue;
    const n = now.byId.get(id) ?? elsewhere(id);
    if (!n) { onRemoved(o); continue; }
    const oType = typeOf(o), nType = typeOf(n);
    const reason = oType !== nType ? `was ${an(oType)} record and is now ${an(nType)} record`
      : o.data.date !== n.data.date && !titlesShare(o.data.title, n.data.title) ? `was created on ${o.data.date} as "${o.data.title}" and is now dated ${n.data.date} and titled "${n.data.title}", with no word in common` : null;
    if (reason) {
      reused.add(id);
      add('history.reused', n, `${id} ${reason}; an ID is never reused, even for a record that was abandoned, so give the new record an ID of its own`);
      continue;
    }

    const from = o.data.status, to = n.data.status;
    const table = TRANSITIONS[nType];
    if (from !== to && table?.[from] && table[to] && !table[from].includes(to))
      add('history.status', n, `status moved from ${from} to ${to} since ${rev}; a ${nType} record does not go back, so record the change in a new record that supersedes this one`);

    if (nType === 'decision') {
      const was = decisionDigest(o.body), is = decisionDigest(n.body);
      // Whatever the status is now, a decision that was decided, or replaced, keeps the text that was decided.
      if (AUTHORISED.includes(from) && was.digest && is.digest !== was.digest) {
        const outcome = DECIDED.includes(to) ? to : DECIDED.includes(from) ? from : undefined;
        const by = added.filter((s) => decides(s, id, outcome, is.digest)).map((s) => s.data.id);
        if (by.length) {
          if (DECIDED.includes(to)) notes.push(diagnostic('history.accepted', n.file, `${id} was decided again since ${rev}, by ${by.join(', ')}; Decision digest ${is.digest}`, { id, extra: { status: to, digest: is.digest } }));
        } else add('history.decided', n, is.digest
          ? `the Decision section of this ${from} decision changed since ${rev}, from ${was.digest} to ${is.digest}, and no SIGH record added since then decides the new text; record a human's decision of it in a new SIGH record, and leave the old one as it was`
          : `the Decision section of this ${from} decision can no longer be read (${is.problem}), and no SIGH record added since ${rev} decides what it says now`);
      }
      const authority = o.data.authority;
      if (AUTHORISED.includes(from) && typeof authority === 'string' && authority !== 'none' && n.data.authority !== authority)
        add('history.authority', n, `authority changed from ${authority} to ${n.data.authority ?? 'nothing'} since ${rev}; a re-decision is a new SIGH record that names the decision, and "authority:" keeps naming the first`);
      if (o.data.date !== n.data.date)
        add('history.frozen', n, `date changed from ${shown(o.data.date)} to ${shown(n.data.date)} since ${rev}; the date of a decision is when it was created, and the order of dates judges its authority, so it is not changed`);
    }

    if (nType === 'authority') {
      const changes = [];
      if (o.data.kind !== n.data.kind) changes.push(`kind from ${o.data.kind} to ${n.data.kind}`);
      if (normaliseSection(sectionText(o.body, 'Statement') ?? '') !== normaliseSection(sectionText(n.body, 'Statement') ?? '')) changes.push('its Statement');
      const before = entriesOf(o.data), after = entriesOf(n.data);
      if ([...new Set(before)].sort().join('\n') !== [...new Set(after)].sort().join('\n') && !isMigration(id, before, after, old)) {
        const gone = before.filter((e) => !after.includes(e)).map(shorten), came = after.filter((e) => !before.includes(e)).map(shorten);
        changes.push(`decides:${gone.length ? ` without ${gone.join(', ')}` : ''}${came.length ? ` with ${came.join(', ')}` : ''}`);
      }
      if (changes.length) add('history.digest', n, `this SIGH record existed at ${rev}, and ${changes.join(' and ')} changed; a human's record is not edited afterwards, so restore it and record any new decision in a new SIGH record that supersedes it`);

      const frozen = FROZEN_SIGH_FIELDS.filter((f) => o.data[f] !== undefined && o.data[f] !== n.data[f]).map((f) => `${f} from ${shown(o.data[f])} to ${shown(n.data[f])}`);
      // A delegation's Scope is its boundary; the Scope of any other kind may be clarified.
      if (o.data.kind === 'delegation' && normaliseSection(sectionText(o.body, 'Scope') ?? '') !== normaliseSection(sectionText(n.body, 'Scope') ?? '')) frozen.push('its Scope');
      if (frozen.length) add('history.frozen', n, `this SIGH record existed at ${rev}, and ${frozen.join(' and ')} changed; these carry its authority and do not change once set, so restore ${frozen.length === 1 ? 'it' : 'them'}, or record a new decision in a new SIGH record`);
    }
  }

  // For the reviewer: each decision that is accepted or rejected now and was not at the revision.
  for (const n of now.records) {
    const id = n.data.id;
    if (typeOf(n) !== 'decision' || typeof id !== 'string' || !DECIDED.includes(n.data.status) || now.ambiguous.has(id) || reused.has(id)) continue;
    const o = old.byId.get(id) ?? oldElsewhere(id);
    if (o && (typeOf(o) !== 'decision' || DECIDED.includes(o.data.status))) continue;
    if (old.ambiguous.has(id)) continue;
    const { digest, problem } = decisionDigest(n.body);
    notes.push(diagnostic('history.accepted', n.file, `${id} ${recent(id) ? 'is new and' : 'became'} ${n.data.status}${n.data.authority && n.data.authority !== 'none' ? ` under ${n.data.authority}` : ''}; Decision digest ${digest ?? `none (${problem})`}`, { id, extra: { status: n.data.status, ...(digest ? { digest } : {}) } }));
  }

  if (old.config && now.config) {
    const gained = now.config.publishable.filter((c) => !old.config.publishable.includes(c));
    const file = now.config.file ?? crapDir;
    if (gained.length) problems.push(diagnostic('history.publishable', file, `publishable gained ${gained.map((c) => `"${c}"`).join(', ')} since ${rev}; records of ${gained.length === 1 ? 'that classification' : 'those classifications'} may now be published, and nothing records who decided that`, { format }));
    if (old.config.public && !now.config.public)
      problems.push(diagnostic('history.publishable', file, `public changed from true to false since ${rev}; the store is no longer checked as published, and what it already published stays in history`, { format }));
  }
  return { problems, notes };
}

/**
 * Compare the stores `stores`, loaded from the folders `dirs` of the project `projectDir`, with the stores at the commit.
 * Each store is compared with the store at the same path. A store at the commit that is gone now is reported as one
 * history.removed warning, naming it and its record count, and its records are compared with records of the same ID in the
 * other stores, so a store moved with its records is compared, not reported as removed. With `all`, every such store is
 * reported; without it, only when the main store, the first, did not exist at the commit, which is what a move looks like.
 * Returns { problems, notes }. Throws history.unavailable when a store is in another repository than its project.
 */
export function checkHistory({ projectDir, dirs, stores, since, all = false }) {
  const rev = since.rev;
  const files = filesAt(projectDir, since);
  const top = topLevel(projectDir);
  const rels = dirs.map((dir) => slash(path.relative(projectDir, dir)));
  dirs.forEach((dir, i) => {
    if (topLevel(dir) !== top) throw unavailable(`the store ${rels[i]} is in another Git repository than its project, such as a submodule, and --since cannot compare it with the project's history; check it as a project of its own`);
  });
  const olds = dirs.map((dir, i) => readStoreAt(projectDir, since, files, rels[i]));
  const checked = new Set(rels.map(pathKey));
  const missing = storesIn(files)
    .filter((rel) => !checked.has(pathKey(rel)) && !fs.existsSync(path.join(projectDir, ...rel.split('/'), 'config.json')))
    .filter(() => all || !olds[0].found)
    .map((rel) => readStoreAt(projectDir, since, files, rel));

  const everyOld = [...olds, ...missing];
  const known = new Set(everyOld.flatMap((o) => [...o.byId.keys(), ...o.ambiguous]));
  const unread = new Set(everyOld.flatMap((o) => o.unreadable.map((u) => pathKey(u.file))));
  const authorityAdded = (store) => store.records.filter((r) => typeOf(r) === 'authority' && typeof r.data.id === 'string' && !known.has(r.data.id) && !unread.has(pathKey(r.file)));
  const inOther = (maps, except) => (id) => { for (const [i, m] of maps.entries()) if (i !== except && m.byId.has(id) && !m.ambiguous.has(id)) return m.byId.get(id); return undefined; };

  const problems = [], notes = [];
  stores.forEach((store, i) => {
    if (!olds[i].found) problems.push(diagnostic('history.store', dirs[i], `no store here at ${rev}; nothing was compared`, { format: store.config.format }));
    const r = compareStores(olds[i], store, {
      crapDir: dirs[i], rev, added: authorityAdded(store),
      elsewhere: inOther(stores, i), oldElsewhere: inOther(everyOld, olds.indexOf(olds[i])),
    });
    problems.push(...r.problems);
    notes.push(...r.notes);
  });
  for (const old of missing) {
    let lost = 0;
    const virtual = { byId: new Map(), ambiguous: new Set(), records: [], config: null, unreadable: [] };
    const r = compareStores(old, virtual, {
      crapDir: old.dir, rev, added: stores.flatMap(authorityAdded), elsewhere: inOther(stores, -1), onRemoved: () => { lost++; },
    });
    problems.push(...r.problems);
    const total = old.records.length, moved = total - lost;
    problems.push(diagnostic('history.removed', old.dir, `the store ${old.relDir} existed at ${rev} with ${total} record${total === 1 ? '' : 's'}, and is no longer a store (it is gone, or has no config.json)${moved ? `; ${moved} of its records are in other stores and were compared there` : ''}; records are not deleted to change history, so restore it, or say in a record where it went`));
  }
  return { problems, notes };
}
