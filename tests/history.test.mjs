// check --since <rev>: what changed in the store since a Git revision. Each case builds a real repository, with a base commit
// tagged "base", then changes the working tree and checks it against the tag.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { CODES } from '../lib/records.mjs';
import { TRANSITIONS } from '../lib/history.mjs';
import { makeStore, writeRecord, gitFixture, decidesEntry, removeTmp } from './helpers.mjs';

const cli = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../bin/crap.mjs');
// Git reads neither the user's configuration nor the system's. Variables that choose a repository are left as they are, to
// show that the tool ignores them.
const isolated = fs.mkdtempSync(path.join(os.tmpdir(), 'crap-gitconfig-'));
fs.writeFileSync(path.join(isolated, 'empty'), '');
process.on('exit', () => removeTmp(isolated));
const gitEnv = (extra = {}) => ({ ...process.env, GIT_CONFIG_GLOBAL: path.join(isolated, 'empty'), GIT_CONFIG_NOSYSTEM: '1', ...extra });
/** Run the CLI without a shell, with an isolated Git configuration. */
function runCrap(args, { cwd = process.cwd(), env = {} } = {}) {
  const r = spawnSync(process.execPath, [cli, ...args], { cwd, env: gitEnv(env), encoding: 'utf8' });
  if (r.error) throw r.error;
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}
/** Run Git outside a fixture, without the variables a hook sets. */
const plainGit = (cwd, ...args) => {
  const env = Object.fromEntries(Object.entries(gitEnv()).filter(([k]) => !k.startsWith('GIT_DIR') && !k.startsWith('GIT_WORK_TREE') && !k.startsWith('GIT_INDEX')));
  const r = spawnSync('git', args, { cwd, env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
};

const V1 = 'Use SQLite on the local disk.';
const V2 = 'Use a hosted multi-tenant database operated by a third party.';
const decision = (over = {}) => ({ id: 'CRAP-0101', title: 'Choose the database', status: 'accepted', authority: 'SIGH-0101', sections: { Decision: V1 }, ...over });
const acceptance = (over = {}) => ({ id: 'SIGH-0101', kind: 'acceptance', title: 'Approve the database', decides: [decidesEntry('CRAP-0101', V1)], sections: { Statement: 'Use SQLite.' }, ...over });
const FORMAT_1 = { format: 1 };

/** A repository whose first commit, tagged "base", holds `records`. Returns { store, git, check(args), codes(args), cleanup }. */
function repo(records = [decision(), acceptance()], config = FORMAT_1) {
  const store = makeStore({ records, config });
  const git = gitFixture(store.root);
  assert.equal(git.commit('base').status, 0);
  assert.equal(git.git('tag', 'base').status, 0);
  const check = (...args) => {
    const r = runCrap(['check', '--since', 'base', '--json', ...args], { cwd: store.root });
    return { status: r.status, stderr: r.stderr, json: r.stdout.trim().startsWith('{') ? JSON.parse(r.stdout) : null, stdout: r.stdout };
  };
  const histories = (...args) => {
    const r = check(...args);
    return { ...r, codes: r.json.problems.filter((p) => p.code.startsWith('history.')).map((p) => [p.code, p.severity, p.id]) };
  };
  return { store, git, check, histories, write: (spec) => writeRecord(store.crapDir, spec), cleanup: store.cleanup };
}

const noStack = (r) => assert.doesNotMatch(r.stderr + r.stdout, /\n\s+at |node:internal|\.mjs:\d+/, 'no stack trace');

test('a change with nothing to report is clean, with no history problems and no notes', () => {
  const t = repo();
  try {
    const r = t.check('--strict');
    assert.equal(r.status, 0, r.stdout);
    assert.deepEqual(r.json.problems, []);
    assert.deepEqual(r.json.notes, []);
    assert.equal(r.json.since, 'base');
  } finally { t.cleanup(); }
});

test('history.removed: a revert that deletes a record is a warning, so exit 0, and 1 with --strict', () => {
  const t = repo([decision(), acceptance(), { id: 'EV-0101', title: 'Benchmark results' }]);
  try {
    fs.rmSync(t.store.paths['EV-0101']);
    const r = t.histories();
    assert.deepEqual(r.codes, [['history.removed', 'warning', 'EV-0101']]);
    assert.equal(r.status, 0);
    assert.match(r.json.problems[0].message, /EV-0101 existed at base as evidence\/EV-0101-benchmark-results\.md/);
    assert.equal(t.check('--strict').status, 1);
  } finally { t.cleanup(); }
});

test('history.removed: a record that is renamed and keeps its ID is not removed', () => {
  const t = repo([decision(), acceptance(), { id: 'EV-0101', title: 'Benchmark results' }]);
  try {
    fs.renameSync(t.store.paths['EV-0101'], path.join(t.store.crapDir, 'evidence', 'EV-0101-benchmark-results-renamed.md'));
    const r = t.histories('--strict');
    assert.deepEqual(r.codes, []);
    assert.equal(r.status, 0, r.stdout);
  } finally { t.cleanup(); }
});

test('history.status: an accepted decision moved back to proposed', () => {
  const t = repo();
  try {
    t.write(decision({ status: 'proposed' }));
    const r = t.histories();
    assert.deepEqual(r.codes, [['history.status', 'error', 'CRAP-0101']]);
    assert.equal(r.status, 1);
    assert.match(r.json.problems.find((p) => p.code === 'history.status').message, /status moved from accepted to proposed since base/);
  } finally { t.cleanup(); }
});

test('history.status: an accepted decision turned into a rejected one in place', () => {
  const t = repo();
  try {
    t.write(decision({ status: 'rejected' }));
    assert.ok(t.histories().codes.some(([c]) => c === 'history.status'));
  } finally { t.cleanup(); }
});

test('history.status: a revoked SIGH record made active again, and withdrawn evidence made current again', () => {
  const t = repo([{ id: 'SIGH-0102', kind: 'objective', status: 'revoked' }, { id: 'EV-0101', status: 'withdrawn' }]);
  try {
    t.write({ id: 'SIGH-0102', kind: 'objective' });
    t.write({ id: 'EV-0101' });
    assert.deepEqual(t.histories().codes, [['history.status', 'error', 'EV-0101'], ['history.status', 'error', 'SIGH-0102']]);
  } finally { t.cleanup(); }
});

test('history.status: a superseded decision made accepted again', () => {
  const t = repo([decision({ status: 'superseded', superseded_by: 'CRAP-0102' }), acceptance(), decision({ id: 'CRAP-0102', title: 'Choose another database', supersedes: ['CRAP-0101'], authority: 'SIGH-0102' }), acceptance({ id: 'SIGH-0102', decides: [decidesEntry('CRAP-0102')], kind: 'decision' })]);
  try {
    t.write(decision());
    assert.deepEqual(t.histories().codes.filter(([c]) => c === 'history.status'), [['history.status', 'error', 'CRAP-0101']]);
  } finally { t.cleanup(); }
});

test('the status transitions are one table, and the moves the specification forbids are not in it', () => {
  assert.deepEqual(Object.keys(TRANSITIONS).sort(), ['authority', 'challenge', 'decision', 'evidence', 'proposal']);
  const allowed = (type, from, to) => TRANSITIONS[type][from].includes(to);
  for (const [type, from, to] of [['decision', 'accepted', 'proposed'], ['decision', 'rejected', 'proposed'], ['decision', 'superseded', 'accepted'], ['authority', 'revoked', 'active'], ['evidence', 'withdrawn', 'current']])
    assert.equal(allowed(type, from, to), false, `${type}: ${from} to ${to}`);
  for (const [type, from, to] of [['decision', 'proposed', 'accepted'], ['decision', 'accepted', 'superseded'], ['authority', 'active', 'revoked'], ['evidence', 'current', 'withdrawn'], ['proposal', 'open', 'promoted']])
    assert.equal(allowed(type, from, to), true, `${type}: ${from} to ${to}`);
});

test('history.decided and history.digest: the Decision text and the SIGH record digest are both changed in one commit (V1/V2)', () => {
  const t = repo();
  try {
    t.write(decision({ sections: { Decision: V2 } }));
    t.write(acceptance({ decides: [decidesEntry('CRAP-0101', V2)] }));
    // check alone sees nothing wrong: the digest matches.
    assert.equal(runCrap(['check', t.store.root]).status, 0);
    const r = t.histories();
    assert.deepEqual(r.codes, [['history.decided', 'error', 'CRAP-0101'], ['history.digest', 'error', 'SIGH-0101']]);
    assert.equal(r.status, 1);
    const messages = r.json.problems.map((p) => p.message).join('\n');
    assert.match(messages, /no SIGH record added since then decides the new text/);
    assert.match(messages, /existed at base, and decides: without CRAP-0101@sha256:[0-9a-f]{12}\.\.\. with CRAP-0101@sha256:[0-9a-f]{12}\.\.\. changed/);
  } finally { t.cleanup(); }
});

test('history.digest: the Statement or the kind of an existing SIGH record was edited', () => {
  const t = repo();
  try {
    t.write(acceptance({ sections: { Statement: 'Use anything.' } }));
    assert.deepEqual(t.histories().codes, [['history.digest', 'error', 'SIGH-0101']]);
    t.write(acceptance({ kind: 'review' }));
    const r = t.histories();
    assert.match(r.json.problems.find((p) => p.code === 'history.digest').message, /kind from acceptance to review changed/);
  } finally { t.cleanup(); }
});

test('history.authority: the authority of an accepted decision is replaced, though the new record decides the same text', () => {
  const t = repo();
  try {
    t.write(acceptance({ id: 'SIGH-0102', title: 'Approve the database again' }));
    t.write(decision({ authority: 'SIGH-0102' }));
    const r = t.histories();
    assert.deepEqual(r.codes, [['history.authority', 'error', 'CRAP-0101']]);
    assert.match(r.json.problems[0].message, /authority changed from SIGH-0101 to SIGH-0102/);
  } finally { t.cleanup(); }
});

test('history.authority: a proposed decision may gain the authority that accepts it', () => {
  const t = repo([decision({ status: 'proposed', authority: 'none' })]);
  try {
    t.write(decision());
    t.write(acceptance());
    const r = t.histories('--strict');
    assert.equal(r.status, 0, r.stdout);
    assert.deepEqual(r.codes, []);
    assert.deepEqual(r.json.notes.map((n) => [n.code, n.severity, n.id, n.status]), [['history.accepted', 'info', 'CRAP-0101', 'accepted']]);
  } finally { t.cleanup(); }
});

test('history.reused: an ID that named one type of record now names another', () => {
  const t = repo([{ id: 'EV-0101', title: 'Benchmark results' }]);
  try {
    t.write({ id: 'EV-0101', type: 'proposal', title: 'Benchmark results', file: 'piss/EV-0101-benchmark-results.md' });
    fs.rmSync(t.store.paths['EV-0101']);
    const r = t.histories();
    assert.deepEqual(r.codes, [['history.reused', 'error', 'EV-0101']]);
    assert.match(r.json.problems.find((p) => p.code === 'history.reused').message, /was an evidence record and is now a proposal record/);
  } finally { t.cleanup(); }
});

test('history.reused: an ID given a different date and a title with no word in common; either alone is not a reuse', () => {
  const t = repo([decision(), acceptance()]);
  try {
    const same = { file: 'decisions/CRAP-0101-choose-the-database.md' };
    t.write(decision({ ...same, title: 'Retire the legacy cache', date: '2026-12-21' }));
    assert.deepEqual(t.histories().codes.filter(([c]) => c === 'history.reused'), [['history.reused', 'error', 'CRAP-0101']]);
    // A retitle on the same day is an edit, and a changed date with the same title is not a reuse, though it is frozen.
    t.write(decision({ ...same, title: 'Retire the legacy cache' }));
    assert.deepEqual(t.histories().codes.filter(([c]) => c === 'history.reused'), []);
    t.write(decision({ ...same, date: '2026-12-19' }));
    assert.deepEqual(t.histories().codes.filter(([c]) => c === 'history.reused'), []);
    assert.deepEqual(t.histories().codes.filter(([c]) => c === 'history.frozen'), [['history.frozen', 'error', 'CRAP-0101']]);
    // A new title that shares a word, with a new date, is an edit too.
    t.write(decision({ ...same, title: 'Choose the database engine', date: '2026-12-21' }));
    assert.deepEqual(t.histories().codes.filter(([c]) => c === 'history.reused'), []);
  } finally { t.cleanup(); }
});

test('history.publishable: publishable gained a classification, and a public store stopped being public', () => {
  const base = { format: 1, classifications: ['public', 'project', 'restricted'], publishable: ['public'], public: true };
  const t = repo([decision(), acceptance()], base);
  try {
    fs.writeFileSync(path.join(t.store.crapDir, 'config.json'), JSON.stringify({ ...base, publishable: ['public', 'project'] }));
    let r = t.histories();
    assert.deepEqual(r.codes, [['history.publishable', 'warning', undefined]]);
    assert.match(r.json.problems[0].message, /publishable gained "project" since base/);
    assert.equal(r.status, 0);
    fs.writeFileSync(path.join(t.store.crapDir, 'config.json'), JSON.stringify({ ...base, public: false }));
    r = t.histories();
    assert.deepEqual(r.codes, [['history.publishable', 'warning', undefined]]);
    assert.match(r.json.problems[0].message, /public changed from true to false/);
    // Narrowing it is not reported.
    fs.writeFileSync(path.join(t.store.crapDir, 'config.json'), JSON.stringify({ ...base, classifications: ['public', 'project'], publishable: ['public'] }));
    assert.deepEqual(t.histories().codes, []);
  } finally { t.cleanup(); }
});

test('a legitimate re-decision passes with no problems, and the decision is listed as decided again', () => {
  const t = repo();
  try {
    t.write(decision({ sections: { Decision: V2, Revisions: '2026-12-21: the decision changed to V2, decided in SIGH-0102.' } }));
    t.write(acceptance({ status: 'superseded', superseded_by: 'SIGH-0102' }));
    t.write(acceptance({ id: 'SIGH-0102', title: 'Approve the hosted database', date: '2026-12-21', supersedes: ['SIGH-0101'], decides: [decidesEntry('CRAP-0101', V2)], sections: { Statement: 'Use the hosted database.' } }));
    const r = t.check('--strict');
    assert.equal(r.status, 0, r.stdout);
    assert.deepEqual(r.json.problems, []);
    assert.equal(r.json.notes.length, 1);
    assert.equal(r.json.notes[0].code, 'history.accepted');
    assert.equal(r.json.notes[0].severity, 'info');
    assert.equal(r.json.notes[0].id, 'CRAP-0101');
    assert.match(r.json.notes[0].digest, /^sha256:[0-9a-f]{64}$/);
    assert.match(r.json.notes[0].message, /was decided again since base, by SIGH-0102/);
    const human = runCrap(['check', '--since', 'base'], { cwd: t.store.root });
    assert.equal(human.status, 0);
    assert.match(human.stdout, /^crap check: 3 records, no problems\ndecided since base:\n {2}crap[\\/]decisions[\\/]CRAP-0101-choose-the-database\.md {2}CRAP-0101 was decided again since base, by SIGH-0102; Decision digest sha256:[0-9a-f]{64} \[history\.accepted\]\n$/);
  } finally { t.cleanup(); }
});

test('a decision rewritten and a new SIGH record that decides a different text still fails', () => {
  const t = repo();
  try {
    t.write(decision({ sections: { Decision: V2 } }));
    t.write(acceptance({ status: 'superseded', superseded_by: 'SIGH-0102' }));
    t.write(acceptance({ id: 'SIGH-0102', title: 'Approve something else', date: '2026-12-21', supersedes: ['SIGH-0101'], decides: [decidesEntry('CRAP-0101', 'Something else.')] }));
    assert.ok(t.histories().codes.some(([c, , id]) => c === 'history.decided' && id === 'CRAP-0101'));
  } finally { t.cleanup(); }
});

test('an editorial change outside the Decision section passes', () => {
  const t = repo();
  try {
    t.write(decision({ sections: { Decision: V1, Problem: 'A clearer problem statement.', Consequences: 'Backups are the operator\'s job.' } }));
    const r = t.histories('--strict');
    assert.equal(r.status, 0, r.stdout);
    assert.deepEqual(r.codes, []);
    assert.deepEqual(r.json.notes, []);
  } finally { t.cleanup(); }
});

test('a decision accepted since the revision is listed with its digest, and never changes the exit code', () => {
  const t = repo([decision({ id: 'CRAP-0102', title: 'Choose the cache', status: 'proposed', authority: 'none' })]);
  try {
    t.write(decision({ id: 'CRAP-0102', title: 'Choose the cache', authority: 'SIGH-0101' }));
    t.write(acceptance({ decides: [decidesEntry('CRAP-0102', V1)] }));
    t.write(decision({ id: 'CRAP-0103', title: 'Choose the queue', status: 'rejected', authority: 'SIGH-0102' }));
    t.write({ id: 'SIGH-0102', kind: 'rejection', title: 'Reject the queue', decides: [decidesEntry('CRAP-0103', V1)] });
    const r = t.check('--strict');
    assert.equal(r.status, 0, r.stdout);
    assert.deepEqual(r.json.notes.map((n) => [n.id, n.status, n.message.replace(/sha256:[0-9a-f]{64}/, 'DIGEST')]), [
      ['CRAP-0102', 'accepted', 'CRAP-0102 became accepted under SIGH-0101; Decision digest DIGEST'],
      ['CRAP-0103', 'rejected', 'CRAP-0103 is new and rejected under SIGH-0102; Decision digest DIGEST'],
    ]);
    assert.equal(r.json.errors + r.json.warnings, 0);
  } finally { t.cleanup(); }
});

test('adding decides: to a SIGH record that had none is the migration, not an edit, when it matches the decision\'s authority at the revision', () => {
  // A store of format 0: the records were written before decides existed.
  const bare = acceptance({ decides: undefined });
  const t = repo([decision(), bare, decision({ id: 'CRAP-0102', title: 'Choose the cache', authority: 'SIGH-0101' }), { id: 'CRAP-0103', title: 'Choose the queue', status: 'proposed', authority: 'none' }], {});
  try {
    t.write(acceptance({ decides: [decidesEntry('CRAP-0101', V1), 'CRAP-0102'] }));
    assert.deepEqual(t.histories().codes, []);
    // An entry for a decision that did not name it as its authority is an edit, and so is a digest of other text.
    t.write(acceptance({ decides: [decidesEntry('CRAP-0101', V1), 'CRAP-0103'] }));
    assert.deepEqual(t.histories().codes, [['history.digest', 'error', 'SIGH-0101']]);
    t.write(acceptance({ decides: [decidesEntry('CRAP-0101', V2)] }));
    assert.deepEqual(t.histories().codes, [['history.digest', 'error', 'SIGH-0101']]);
  } finally { t.cleanup(); }
  // Once it has entries, they are frozen.
  const u = repo([decision(), acceptance()], {});
  try {
    u.write(acceptance({ decides: [] }));
    assert.deepEqual(u.histories().codes, [['history.digest', 'error', 'SIGH-0101']]);
  } finally { u.cleanup(); }
});

test('--all applies the history checks to nested stores, each against the same revision', () => {
  const store = makeStore({ records: [decision(), acceptance()], config: FORMAT_1, files: {
    'packages/a/crap/config.json': '{ "format": 1 }\n',
    'packages/a/crap/evidence/EV-0201-nested-evidence.md': '---\nid: EV-0201\ntype: evidence\ntitle: Nested evidence\nstatus: current\ndate: 2026-12-20\nclassification: public\norigin: observed\nverification: unverified\n---\n\n## Claim\n\nText.\n\n## Source\n\nText.\n\n## Reproduction\n\nText.\n',
  } });
  try {
    const git = gitFixture(store.root);
    assert.equal(git.commit('base').status, 0);
    assert.equal(git.git('tag', 'base').status, 0);
    fs.rmSync(path.join(store.root, 'packages/a/crap/evidence/EV-0201-nested-evidence.md'));
    const alone = JSON.parse(runCrap(['check', '--since', 'base', '--json'], { cwd: store.root }).stdout);
    assert.deepEqual(alone.problems.map((p) => p.code), ['store.nested']);
    const all = runCrap(['check', '--all', '--since', 'base', '--json'], { cwd: store.root });
    assert.equal(all.status, 0);
    const found = JSON.parse(all.stdout).problems;
    assert.deepEqual(found.map((p) => [p.code, p.id, p.file]), [['history.removed', 'EV-0201', 'packages/a/crap/evidence/EV-0201-nested-evidence.md']]);
  } finally { store.cleanup(); }
});

test('history.unavailable: a revision that does not resolve exits 2 with a message and no stack trace', () => {
  const t = repo();
  try {
    const human = runCrap(['check', '--since', 'does-not-exist'], { cwd: t.store.root });
    assert.equal(human.status, 2);
    assert.equal(human.stdout, '');
    assert.match(human.stderr, /^crap: "does-not-exist" is not a commit in this repository; check the name, and fetch the branch first if it is a remote one\n$/);
    noStack(human);
    const json = runCrap(['check', '--since=does-not-exist', '--json'], { cwd: t.store.root });
    assert.equal(json.status, 2);
    assert.equal(JSON.parse(json.stdout).error.code, 'history.unavailable');
    assert.equal(runCrap(['check', '--since'], { cwd: t.store.root }).status, 2);
    assert.match(runCrap(['check', '--since', '--strict'], { cwd: t.store.root }).stderr, /--since needs a value/);
    assert.match(runCrap(['check', '--since=-x'], { cwd: t.store.root }).stderr, /--since needs a revision/);
  } finally { t.cleanup(); }
});

test('history.unavailable: a project that is not in a Git repository exits 2', () => {
  const store = makeStore({ records: [decision(), acceptance()], config: FORMAT_1 });
  try {
    const r = runCrap(['check', '--since', 'main'], { cwd: store.root });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /^crap: --since needs the project to be in a Git repository, and it is not\n$/);
    noStack(r);
    const json = runCrap(['check', '--since', 'main', '--json'], { cwd: store.root });
    assert.equal(JSON.parse(json.stdout).error.code, 'history.unavailable');
  } finally { store.cleanup(); }
});

test('history.unavailable: a shallow clone that lacks the revision says to fetch more history', () => {
  const t = repo();
  const dest = fs.mkdtempSync(path.join(os.tmpdir(), 'crap-clone-'));
  try {
    const first = t.git.git('rev-parse', 'base').stdout.trim();
    t.write(decision({ sections: { Decision: V1, Problem: 'Changed.' } }));
    assert.equal(t.git.commit('second').status, 0);
    plainGit(dest, 'clone', '-q', '--depth', '1', pathToFileURL(t.store.root).href, path.join(dest, 'work'));
    assert.equal(plainGit(path.join(dest, 'work'), 'rev-parse', '--is-shallow-repository').trim(), 'true');
    const r = runCrap(['check', '--since', first], { cwd: path.join(dest, 'work') });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /^crap: "[0-9a-f]{40}" is not a commit in this shallow clone; fetch more history \(git fetch --deepen=<n>, or git fetch --unshallow\), then check again\n$/);
    noStack(r);
    // The tip itself is there.
    assert.equal(runCrap(['check', '--since', 'HEAD'], { cwd: path.join(dest, 'work') }).status, 0);
  } finally { removeTmp(dest); t.cleanup(); }
});

test('every history code has a severity, and the unavailable code is fatal', () => {
  assert.deepEqual(Object.entries(CODES).filter(([c]) => c.startsWith('history.')), [
    ['history.removed', 'warning'], ['history.unreadable', 'warning'], ['history.store', 'warning'], ['history.frozen', 'error'], ['history.status', 'error'], ['history.decided', 'error'], ['history.digest', 'error'],
    ['history.authority', 'error'], ['history.reused', 'error'], ['history.publishable', 'warning'], ['history.accepted', 'info'], ['history.unavailable', 'fatal'],
  ]);
});

// --- Corrections after review ---

const delegation = (over = {}) => ({ id: 'SIGH-0105', kind: 'delegation', title: 'Delegate the storage choices', sections: { Statement: 'Choose storage as you see fit.', Scope: 'Storage choices in this project.' }, ...over });
const overrideSigh = (over = {}) => ({ id: 'SIGH-0106', kind: 'override', title: 'Override the storage choice', decides: ['CRAP-0101'], sections: { Statement: 'Use SQLite.' }, ...over });

for (const [name, authority, extra] of [['a delegation', delegation(), []], ['an override', overrideSigh(), []]]) {
  test(`history.decided: a decision under ${name} is rewritten while it is superseded by a new decision`, () => {
    const t = repo([decision({ authority: authority.id }), authority, ...extra], FORMAT_1);
    try {
      t.write(decision({ authority: authority.id, status: 'superseded', superseded_by: 'CRAP-0102', sections: { Decision: V2 } }));
      t.write(decision({ id: 'CRAP-0102', title: 'Choose the hosted database', supersedes: ['CRAP-0101'], authority: authority.id, sections: { Decision: V2 } }));
      const r = t.histories();
      assert.deepEqual(r.codes.filter(([c]) => c !== 'history.accepted'), [['history.decided', 'error', 'CRAP-0101']]);
      assert.equal(r.status, 1);
      // Superseding it without touching the text is fine.
      t.write(decision({ authority: authority.id, status: 'superseded', superseded_by: 'CRAP-0102' }));
      assert.deepEqual(t.histories().codes, []);
    } finally { t.cleanup(); }
  });
}

test('history.decided: a rewritten superseded decision is covered by a new SIGH record that decides the new text, and only by an active one', () => {
  const t = repo([decision({ authority: 'SIGH-0106' }), overrideSigh()], FORMAT_1);
  try {
    t.write(decision({ authority: 'SIGH-0106', status: 'superseded', superseded_by: 'CRAP-0102', sections: { Decision: V2 } }));
    t.write(decision({ id: 'CRAP-0102', title: 'Choose the hosted database', supersedes: ['CRAP-0101'], authority: 'SIGH-0107', sections: { Decision: V2 } }));
    t.write(overrideSigh({ id: 'SIGH-0107', title: 'Override again', decides: ['CRAP-0101', 'CRAP-0102'], status: 'superseded', superseded_by: 'SIGH-0108' }));
    assert.ok(t.histories().codes.some(([c]) => c === 'history.decided'), 'a superseded new record does not decide it');
    t.write(overrideSigh({ id: 'SIGH-0107', title: 'Override again', decides: ['CRAP-0101', 'CRAP-0102'] }));
    assert.deepEqual(t.histories().codes.filter(([c]) => c !== 'history.accepted'), []);
  } finally { t.cleanup(); }
});

test('history.digest: the migration exception does not accept a decision through a review that was only context', () => {
  const review = { id: 'SIGH-0101', kind: 'review', title: 'Review the database choice' };
  const t = repo([decision({ status: 'proposed' }), review], FORMAT_1);
  try {
    t.write(decision({ authority: 'SIGH-0101' }));
    t.write({ ...review, decides: [decidesEntry('CRAP-0101', V1)] });
    assert.deepEqual(t.histories().codes, [['history.digest', 'error', 'SIGH-0101']]);
  } finally { t.cleanup(); }
});

// A store written by hand, with one evidence record, at a path of the project.
const nestedFiles = (where, ...ids) => Object.fromEntries([[`${where}/config.json`, '{ "format": 1 }\n'], ...ids.map((id) => [`${where}/evidence/${id}-nested-evidence.md`,
  `---\nid: ${id}\ntype: evidence\ntitle: Nested evidence\nstatus: current\ndate: 2026-12-20\nclassification: public\norigin: observed\nverification: unverified\n---\n\n## Claim\n\nText.\n\n## Source\n\nText.\n\n## Reproduction\n\nText.\n`])]);
function project(files, config = FORMAT_1) {
  const store = makeStore({ records: [decision(), acceptance()], config, files });
  const git = gitFixture(store.root);
  assert.equal(git.commit('base').status, 0);
  assert.equal(git.git('tag', 'base').status, 0);
  const check = (...args) => {
    const r = runCrap(['check', '--since', 'base', '--json', ...args], { cwd: store.root });
    return { status: r.status, stderr: r.stderr, json: r.stdout.trim().startsWith('{') ? JSON.parse(r.stdout) : null };
  };
  return { store, git, check, codes: (...args) => check(...args).json.problems.filter((p) => p.code !== 'store.nested').map((p) => [p.code, p.severity, p.id, p.file]) };
}

test('history.removed: a nested store moved with git mv is compared at its new place, and the old place is reported as gone', () => {
  const t = project(nestedFiles('packages/a/crap', 'EV-0201', 'EV-0202'));
  try {
    assert.equal(t.git.git('mv', 'packages/a', 'packages/b').status, 0);
    const r = t.check('--all');
    assert.equal(r.status, 0);
    assert.deepEqual(r.json.problems.map((p) => [p.code, p.severity, p.file]), [
      ['history.store', 'warning', 'packages/b/crap'],
      ['history.removed', 'warning', 'packages/a/crap'],
    ]);
    assert.match(r.json.problems[0].message, /^no store here at base; nothing was compared$/);
    assert.match(r.json.problems[1].message, /^the store packages\/a\/crap existed at base with 2 records, and is no longer a store \(it is gone, or has no config\.json\); 2 of its records are in other stores and were compared there;/);
    // The records moved with it, so none is reported as removed.
    assert.equal(r.json.problems.some((p) => p.id), false);
  } finally { t.store.cleanup(); }
});

test('history.removed: a nested store deleted with rm -r is one warning naming the store and its record count, and only with --all', () => {
  const t = project(nestedFiles('packages/a/crap', 'EV-0201', 'EV-0202', 'EV-0203'));
  try {
    fs.rmSync(path.join(t.store.root, 'packages/a'), { recursive: true });
    const all = t.check('--all');
    assert.equal(all.status, 0);
    assert.deepEqual(all.json.problems.map((p) => [p.code, p.severity, p.file]), [['history.removed', 'warning', 'packages/a/crap']]);
    assert.match(all.json.problems[0].message, /the store packages\/a\/crap existed at base with 3 records, and is no longer a store/);
    assert.deepEqual(t.codes(), [], 'without --all, only the main store is reported');
  } finally { t.store.cleanup(); }
});

test('history.removed: a store whose config.json was deleted is no longer a store', () => {
  const t = project(nestedFiles('packages/a/crap', 'EV-0201'));
  try {
    fs.rmSync(path.join(t.store.root, 'packages/a/crap/config.json'));
    assert.deepEqual(t.codes('--all').map(([c, s, , f]) => [c, s, f]), [['history.removed', 'warning', 'packages/a/crap']]);
  } finally { t.store.cleanup(); }
});

test('history.store: a main store that did not exist at the revision is said so, and the store it came from is reported as gone', () => {
  const store = makeStore({ records: [], config: FORMAT_1, files: nestedFiles('old/crap', 'EV-0201') });
  fs.rmSync(store.crapDir, { recursive: true });
  try {
    const git = gitFixture(store.root);
    assert.equal(git.commit('base').status, 0);
    assert.equal(git.git('tag', 'base').status, 0);
    assert.equal(git.git('mv', 'old/crap', 'crap').status, 0);
    const r = runCrap(['check', '--since', 'base', '--json'], { cwd: store.root });
    assert.equal(r.status, 0, r.stdout);
    assert.deepEqual(JSON.parse(r.stdout).problems.map((p) => [p.code, p.file]), [['history.store', 'crap'], ['history.removed', 'old/crap']]);
  } finally { store.cleanup(); }
});

test('history.unavailable: a store that is a repository of its own, such as a submodule, is not compared with the project\'s history', () => {
  const t = repo();
  try {
    plainGit(t.store.crapDir, 'init', '-q');
    const r = runCrap(['check', '--since', 'base'], { cwd: t.store.root });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /^crap: the store crap is in another Git repository than its project, such as a submodule, and --since cannot compare it/);
    assert.doesNotMatch(r.stderr, /fetch more history/);
  } finally { t.cleanup(); }
});

const sighRevoked = (over = {}) => ({ id: 'SIGH-0102', kind: 'objective', status: 'revoked', revoked_by: 'SIGH-0103', ...over });

test('history.frozen: a revocation made valid again, and revoked_by moved to a later record', () => {
  const t = repo([sighRevoked({ revocation: 'void', revoked_by: undefined }), sighRevoked({ id: 'SIGH-0104', revoked_by: 'SIGH-0103' }), { id: 'SIGH-0103', kind: 'decision', date: '2026-12-20' }, { id: 'SIGH-0109', kind: 'decision', date: '2026-12-25' }], FORMAT_1);
  try {
    t.write(sighRevoked({ revoked_by: undefined }));
    let r = t.histories();
    assert.deepEqual(r.codes, [['history.frozen', 'error', 'SIGH-0102']]);
    assert.match(r.json.problems.find((p) => p.code === 'history.frozen').message, /revocation from "void" to nothing changed/);
    t.write(sighRevoked({ revocation: 'void', revoked_by: undefined }));
    t.write(sighRevoked({ id: 'SIGH-0104', revoked_by: 'SIGH-0109' }));
    r = t.histories();
    assert.deepEqual(r.codes, [['history.frozen', 'error', 'SIGH-0104']]);
    assert.match(r.json.problems.find((p) => p.code === 'history.frozen').message, /revoked_by from "SIGH-0103" to "SIGH-0109" changed/);
  } finally { t.cleanup(); }
});

test('history.frozen: by, date, a decision\'s date and a delegation\'s Scope', () => {
  const t = repo([decision(), acceptance(), delegation()], FORMAT_1);
  try {
    t.write(acceptance({ by: 'maintainers' }));
    assert.deepEqual(t.histories().codes, [['history.frozen', 'error', 'SIGH-0101']]);
    t.write(acceptance());
    t.write(acceptance({ date: '2026-12-21' }));
    assert.deepEqual(t.histories().codes, [['history.frozen', 'error', 'SIGH-0101']]);
    t.write(acceptance());
    // Backdating a decision.
    t.write(decision({ date: '2026-12-01' }));
    assert.deepEqual(t.histories().codes, [['history.frozen', 'error', 'CRAP-0101']]);
    t.write(decision());
    // Widening a delegation's Scope.
    t.write(delegation({ sections: { Statement: 'Choose storage as you see fit.', Scope: 'Every choice in this project.' } }));
    let r = t.histories();
    assert.deepEqual(r.codes, [['history.frozen', 'error', 'SIGH-0105']]);
    assert.match(r.json.problems[0].message, /its Scope changed/);
    // The Scope of another kind may be clarified.
    t.write(delegation());
    t.write(acceptance({ sections: { Statement: 'Use SQLite.', Scope: 'Only the local database.' } }));
    assert.deepEqual(t.histories().codes, []);
  } finally { t.cleanup(); }
});

test('history.frozen: a value going from absent to set is a normal step, and a resolved challenge still cannot reopen', () => {
  const t = repo([decision(), acceptance(), { id: 'SNITCH-0101', status: 'resolved' }], FORMAT_1);
  try {
    t.write(acceptance({ status: 'superseded', superseded_by: 'SIGH-0102' }));
    t.write(acceptance({ id: 'SIGH-0102', title: 'Approve it again', date: '2026-12-21', supersedes: ['SIGH-0101'], decides: [decidesEntry('CRAP-0101', V1)] }));
    assert.deepEqual(t.histories().codes, []);
    t.write({ id: 'SNITCH-0101', status: 'open' });
    assert.deepEqual(t.histories().codes, [['history.status', 'error', 'SNITCH-0101']]);
  } finally { t.cleanup(); }
});

test('git is started outside the project: a git.cmd, git.bat, git.com or git.exe in the project or the store is not run', () => {
  const t = repo();
  const markers = [];
  try {
    for (const dir of [t.store.root, t.store.crapDir]) {
      for (const name of ['git.cmd', 'git.bat']) {
        const marker = path.join(dir, `marker-${name}`);
        markers.push(marker);
        fs.writeFileSync(path.join(dir, name), `@echo off\r\necho ran> "${marker}"\r\n`);
        fs.writeFileSync(path.join(dir, name.replace(/^git\./, 'git2.')), 'x'); // an unrelated file
      }
      for (const name of ['git.com', 'git.exe']) fs.writeFileSync(path.join(dir, name), 'not a program');
      if (process.platform !== 'win32') for (const name of ['git.cmd', 'git.bat']) fs.chmodSync(path.join(dir, name), 0o755);
    }
    for (const cwd of [t.store.root, t.store.crapDir]) {
      const r = runCrap(['check', '--since', 'base'], { cwd });
      assert.equal(r.status, 0, r.stdout + r.stderr);
    }
    for (const marker of markers) assert.equal(fs.existsSync(marker), false, `${path.basename(marker)} was run`);
  } finally { t.cleanup(); }
});

test('GIT_DIR and the other variables that choose a repository are ignored: the tool reads the project\'s own repository', () => {
  const t = repo();
  const other = repo([{ id: 'EV-0900', title: 'Another repository entirely' }]);
  try {
    fs.rmSync(t.store.paths['CRAP-0101']);
    const env = { GIT_DIR: path.join(other.store.root, '.git'), GIT_WORK_TREE: other.store.root, GIT_INDEX_FILE: path.join(other.store.root, '.git', 'index'), GIT_CEILING_DIRECTORIES: os.tmpdir() };
    const r = runCrap(['check', '--since', 'base', '--json'], { cwd: t.store.root, env });
    const found = JSON.parse(r.stdout).problems.filter((p) => p.code.startsWith('history.')).map((p) => [p.code, p.id]);
    assert.deepEqual(found, [['history.removed', 'CRAP-0101']]);
  } finally { other.cleanup(); t.cleanup(); }
});
