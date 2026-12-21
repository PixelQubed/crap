// What changed since a revision: `crap check --since <rev>`. The store at <rev> is read with Git, using only
// `git show <rev>:<path>` and `git ls-tree -r --name-only <rev>`, and compared with the store on disk.
// Resolving the revision and finding the repository use `git rev-parse`, which reads no content.
// docs/spec/governance.md#history and docs/cli.md#checking-history describe the rules.
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseRecord } from './frontmatter.mjs';
import { diagnostic, CrapError } from './diagnostics.mjs';
import { TYPES, parseConfig } from './records.mjs';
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
// A decision whose authority was given: its "authority:" is not replaced afterwards.
const AUTHORISED = ['accepted', 'rejected', 'superseded'];
const an = (word) => `${/^[aeiou]/.test(word) ? 'an' : 'a'} ${word}`;
const typeOf = (rec) => rec.data.type ?? rec.folderType;
const unavailable = (reason) => new CrapError('history.unavailable', reason);
const MORE_HISTORY = 'fetch more history (git fetch --deepen=<n>, or git fetch --unshallow), then check again';

/** Run Git in `cwd`, without a shell. Returns { status, stdout }. Throws history.unavailable when Git cannot be run. */
function git(cwd, args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  if (r.error) throw unavailable(r.error.code === 'ENOENT' ? 'git is not installed, or is not on the PATH, and --since reads history with it' : `git could not be run (${r.error.code ?? r.error.message})`);
  return { status: r.status, stdout: r.stdout };
}

/**
 * The commit `rev` names, as { rev, commit }, for the project folder `projectDir`. Throws usage for a missing or option-like
 * revision, and history.unavailable when the folder is not in a Git working tree, the revision is not a commit here, or
 * the clone is shallow and lacks it.
 */
export function resolveSince(projectDir, rev) {
  if (typeof rev !== 'string' || rev === '' || rev.startsWith('-')) throw new CrapError('usage', '--since needs a revision, such as --since origin/main');
  const inside = git(projectDir, ['rev-parse', '--is-inside-work-tree']);
  if (inside.status !== 0 || inside.stdout.trim() !== 'true') throw unavailable('--since needs the project to be in a Git repository, and it is not');
  const found = git(projectDir, ['rev-parse', '--verify', '--quiet', `${rev}^{commit}`]);
  const commit = found.stdout.trim();
  if (found.status !== 0 || !/^[0-9a-f]{40,64}$/.test(commit)) {
    const shallow = git(projectDir, ['rev-parse', '--is-shallow-repository']).stdout.trim() === 'true';
    throw unavailable(shallow
      ? `"${rev}" is not a commit in this shallow clone; ${MORE_HISTORY}`
      : `"${rev}" is not a commit in this repository; check the name, and fetch the branch first if it is a remote one`);
  }
  return { rev, commit };
}

const RECORD_FILE = new RegExp(`^(${Object.values(TYPES).map((t) => t.dir).join('|')})/[^/]+\\.md$`);
const typeByDir = new Map(Object.entries(TYPES).map(([type, t]) => [t.dir, type]));

/**
 * The store at `crapDir` as it was at the commit: { found, config, records, byId, ambiguous }. `found` is false when the
 * store had no files then. Records are read with the same parser as the store on disk; a file that cannot be parsed is left out.
 * Each record is { file, rel, folderType, data, body }, where `file` is where it would be on disk now.
 */
export function readStoreAt(crapDir, { rev, commit }) {
  const incomplete = (what) => unavailable(`cannot read ${what} at "${rev}"; the history may be incomplete: ${MORE_HISTORY}`);
  const listed = git(crapDir, ['ls-tree', '-r', '--name-only', '-z', commit, '--', '.']);
  if (listed.status !== 0) throw incomplete('the store');
  const names = listed.stdout.split('\0').filter(Boolean).sort();
  const show = (rel) => {
    const r = git(crapDir, ['show', `${commit}:./${rel}`]);
    if (r.status !== 0) throw incomplete(rel);
    return r.stdout;
  };
  let config = null;
  if (names.includes('config.json')) {
    try { config = parseConfig(show('config.json')); } catch (e) { if (!(e instanceof CrapError)) throw e; }
  } else if (names.length) config = parseConfig('{}');
  const records = [], byId = new Map(), ambiguous = new Set();
  for (const rel of names.filter((n) => RECORD_FILE.test(n))) {
    let parsed;
    try { parsed = parseRecord(show(rel)); } catch (e) { if (e instanceof CrapError) throw e; continue; }
    const rec = { file: path.join(crapDir, ...rel.split('/')), rel, folderType: typeByDir.get(rel.split('/')[0]), data: parsed.data, body: parsed.body };
    records.push(rec);
    const id = rec.data.id;
    if (typeof id !== 'string' || !id) continue;
    if (byId.has(id) || ambiguous.has(id)) { ambiguous.add(id); byId.delete(id); } else byId.set(id, rec);
  }
  return { found: names.length > 0, config, records, byId, ambiguous };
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

/**
 * Whether `s`, a SIGH record added since the revision, decides the decision `id` with Decision digest `digest`: a decision
 * or override that names it, or an acceptance (of an accepted decision), rejection (of a rejected one) or review that names
 * it with that digest. A revoked record decides nothing.
 */
function decides(s, id, status, digest) {
  const d = s.data;
  if (d.status === 'revoked') return false;
  const entry = decidesOf(d).find((e) => e.id === id);
  if (!entry) return false;
  if (['decision', 'override'].includes(d.kind)) return true;
  if (d.kind === 'acceptance' && status !== 'accepted') return false;
  if (d.kind === 'rejection' && status !== 'rejected') return false;
  return ['acceptance', 'rejection', 'review'].includes(d.kind) && digest !== undefined && entry.digest === digest;
}

/**
 * Whether adding `decides:` to the SIGH record `id` is the migration to the binding of approvals, not an edit: it had none
 * at the revision, and each entry names a decision whose "authority:" named this record then, with, if it has a digest,
 * the digest of that decision's Decision section then.
 */
function isMigration(id, before, after, old) {
  if (before.length > 0) return false;
  return after.every((raw) => {
    const e = decidesEntry(raw);
    const target = old.byId.get(e.id);
    if (!target || typeOf(target) !== 'decision' || target.data.authority !== id) return false;
    return !e.digest || decisionDigest(target.body).digest === e.digest;
  });
}

/**
 * Compare the store `old`, as readStoreAt() read it, with the loaded store `now`, in the folder `crapDir`.
 * Returns { problems, notes }: the history.* errors and warnings, and the history.accepted notes, which never fail a check.
 */
export function compareStores(old, now, { crapDir, rev }) {
  const problems = [], notes = [];
  const add = (code, rec, message) => problems.push(diagnostic(code, rec.file, message, { id: rec.data.id, format: now.config.format }));
  const added = now.records.filter((r) => typeOf(r) === 'authority' && typeof r.data.id === 'string' && !old.byId.has(r.data.id) && !old.ambiguous.has(r.data.id));
  const recent = (id) => !old.byId.has(id) && !old.ambiguous.has(id);
  const reused = new Set();

  for (const o of old.records) {
    const id = o.data.id;
    if (typeof id !== 'string' || !id || old.ambiguous.has(id)) continue;
    const n = now.byId.get(id);
    if (!n) {
      if (!now.ambiguous.has(id)) problems.push(diagnostic('history.removed', o.file, `${id} existed at ${rev} as ${o.rel}, and is gone; records are not deleted to change history, so restore it, or supersede it with a new record`, { id, format: now.config.format }));
      continue;
    }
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
      if (DECIDED.includes(from) && DECIDED.includes(to) && was.digest && is.digest !== was.digest) {
        const by = added.filter((s) => decides(s, id, to, is.digest)).map((s) => s.data.id);
        if (by.length) notes.push(diagnostic('history.accepted', n.file, `${id} was decided again since ${rev}, by ${by.join(', ')}; Decision digest ${is.digest}`, { id, extra: { status: to, digest: is.digest } }));
        else add('history.decided', n, is.digest
          ? `the Decision section of this ${from} decision changed since ${rev}, from ${was.digest} to ${is.digest}, and no SIGH record added since then decides the new text; record a human's decision of it in a new SIGH record, and leave the old one as it was`
          : `the Decision section of this ${from} decision can no longer be read (${is.problem}), and no SIGH record added since ${rev} decides what it says now`);
      }
      const authority = o.data.authority;
      if (AUTHORISED.includes(from) && typeof authority === 'string' && authority !== 'none' && n.data.authority !== authority)
        add('history.authority', n, `authority changed from ${authority} to ${n.data.authority ?? 'nothing'} since ${rev}; a re-decision is a new SIGH record that names the decision, and "authority:" keeps naming the first`);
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
    }
  }

  // For the reviewer: each decision that is accepted or rejected now and was not at the revision.
  for (const n of now.records) {
    const id = n.data.id;
    if (typeOf(n) !== 'decision' || typeof id !== 'string' || !DECIDED.includes(n.data.status) || now.ambiguous.has(id) || reused.has(id)) continue;
    const o = old.byId.get(id);
    if (o && (typeOf(o) !== 'decision' || DECIDED.includes(o.data.status))) continue;
    if (old.ambiguous.has(id)) continue;
    const { digest, problem } = decisionDigest(n.body);
    notes.push(diagnostic('history.accepted', n.file, `${id} ${recent(id) ? 'is new and' : 'became'} ${n.data.status}${n.data.authority && n.data.authority !== 'none' ? ` under ${n.data.authority}` : ''}; Decision digest ${digest ?? `none (${problem})`}`, { id, extra: { status: n.data.status, ...(digest ? { digest } : {}) } }));
  }

  if (old.config) {
    const gained = now.config.publishable.filter((c) => !old.config.publishable.includes(c));
    const file = now.config.file ?? crapDir;
    if (gained.length) problems.push(diagnostic('history.publishable', file, `publishable gained ${gained.map((c) => `"${c}"`).join(', ')} since ${rev}; records of ${gained.length === 1 ? 'that classification' : 'those classifications'} may now be published, and nothing records who decided that`, { format: now.config.format }));
    if (old.config.public && !now.config.public)
      problems.push(diagnostic('history.publishable', file, `public changed from true to false since ${rev}; the store is no longer checked as published, and what it already published stays in history`, { format: now.config.format }));
  }
  return { problems, notes };
}

/** Read the store `crapDir` at the commit and compare it with `store`, which is that folder loaded now. */
export function checkHistory(crapDir, store, since) {
  return compareStores(readStoreAt(crapDir, since), store, { crapDir, rev: since.rev });
}
