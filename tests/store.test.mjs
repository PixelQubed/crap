// Every Markdown file under crap/ is either read as a record or reported.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { makeStore, runCrap, removeTmp, tmpProject } from './helpers.mjs';

const stray = ['crap/piss/lane-1/x.md', 'crap/decsions/x.md', 'crap/piss/PISS-0001-x.MD', 'crap/notes.md'];

for (const file of stray) {
  test(`${file} is reported as store.unrecognised, a warning that fails only with --strict`, () => {
    const store = makeStore({ records: [{ type: 'proposal' }], files: { [file]: '---\nid: PISS-0001\n---\n' } });
    try {
      const r = runCrap(['check'], { cwd: store.root });
      assert.equal(r.status, 0, r.stdout);
      assert.match(r.stdout, /warning: not read as a record: .*\[store\.unrecognised\]/);
      assert.match(r.stdout, /crap check: 0 errors, 1 warning in 1 records/);
      const json = JSON.parse(runCrap(['check', '--json'], { cwd: store.root }).stdout);
      assert.deepEqual(json.problems.map((p) => [p.code, p.severity, p.file]), [['store.unrecognised', 'warning', file]]);
      assert.equal(runCrap(['check', '--strict'], { cwd: store.root }).status, 1);
    } finally { store.cleanup(); }
  });
}

test('crap/README.md is not reported', () => {
  const store = makeStore({ records: [{ type: 'proposal' }], files: { 'crap/README.md': '# Records\n' } });
  try {
    const r = runCrap(['check', '--strict'], { cwd: store.root });
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /1 records, no problems/);
  } finally { store.cleanup(); }
});

test('README.md in the store root is exempt in any case, and .git and node_modules are not searched', () => {
  const store = makeStore({
    records: [{ type: 'proposal' }],
    files: { 'crap/readme.md': '# Records\n', 'crap/node_modules/pkg/README.md': '# A package\n', 'crap/.git/notes.md': 'x\n' },
  });
  try {
    const r = runCrap(['check', '--strict'], { cwd: store.root });
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /1 records, no problems/);
  } finally { store.cleanup(); }
});

test('a type folder spelt in another case is not reported where the file system ignores case', { skip: !['win32', 'darwin'].includes(process.platform) && 'the file system is case-sensitive here' }, () => {
  const store = makeStore({ records: [{ id: 'CRAP-0101', title: 'Use a cache' }, { id: 'EV-0101', refs: ['CRAP-0101'] }] });
  try {
    fs.renameSync(path.join(store.crapDir, 'decisions'), path.join(store.crapDir, 'Decisions'));
    const r = runCrap(['check', '--links', '--strict'], { cwd: store.root });
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /2 records, no problems/);
  } finally { store.cleanup(); }
});

// Finding the store: from a subfolder, at the repository boundary, and by explicit argument.
const tmpRoot = (prefix) => tmpProject(prefix);
const filesIn = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir) : []);
const CONFIG = '{}\n';

test('every command finds the project store from a subfolder two levels down', () => {
  const store = makeStore({ records: [{ id: 'CRAP-0101', title: 'Use a cache' }] });
  try {
    const deep = path.join(store.root, 'src', 'lib');
    fs.mkdirSync(deep, { recursive: true });
    assert.match(runCrap(['check'], { cwd: deep }).stdout, /1 records, no problems/);
    assert.match(runCrap(['list'], { cwd: deep }).stdout, /^CRAP-0101 /);
    assert.match(runCrap(['inspect', 'CRAP-0101'], { cwd: deep }).stdout, /id: CRAP-0101/);
    const made = runCrap(['new', 'piss', 'A proposal'], { cwd: deep });
    assert.equal(made.status, 0, made.stderr);
    assert.equal(filesIn(path.join(store.crapDir, 'piss')).length, 1);
    assert.equal(fs.existsSync(path.join(deep, 'crap')), false, 'no store was made in the subfolder');
    assert.match(runCrap(['check', '--links'], { cwd: deep }).stdout, /2 records, no problems, all links resolve/);
  } finally { store.cleanup(); }
});

test('the test fixtures stop the search at their own root, so a store outside the test is never seen', () => {
  const outer = tmpProject('crap-outer-');
  try {
    // A stray store one level above a temporary root that has .git.
    fs.mkdirSync(path.join(outer, 'crap', 'piss'), { recursive: true });
    fs.writeFileSync(path.join(outer, 'crap', 'config.json'), CONFIG);
    const store = makeStore({}, { prefix: 'crap-inner-' });
    try {
      assert.ok(fs.existsSync(path.join(store.root, '.git')));
      const inner = path.join(outer, 'inner');
      fs.mkdirSync(path.join(inner, '.git'), { recursive: true });
      fs.mkdirSync(path.join(inner, 'sub'));
      for (const command of [['check'], ['list'], ['new', 'piss', 'A proposal']]) {
        const r = runCrap(command, { cwd: path.join(inner, 'sub') });
        assert.equal(r.status, 2, command.join(' '));
        assert.match(r.stderr, /store\.missing|no crap\/ folder/);
      }
      assert.deepEqual(filesIn(path.join(outer, 'crap', 'piss')), []);
    } finally { store.cleanup(); }
  } finally { removeTmp(outer); }
});

test('the walk stops at the repository root, so a store above it is not used', () => {
  const store = makeStore({ records: [{ id: 'CRAP-0101' }] });
  try {
    const repo = path.join(store.root, 'repo');
    fs.mkdirSync(path.join(repo, '.git'), { recursive: true });
    fs.mkdirSync(path.join(repo, 'sub'));
    for (const command of [['check'], ['list'], ['inspect', 'CRAP-0101'], ['new', 'piss', 'A proposal']]) {
      const r = runCrap(command, { cwd: path.join(repo, 'sub') });
      assert.equal(r.status, 2, command.join(' '));
      assert.match(r.stderr, /^crap: no crap\/ folder in \. or above it; create one with "crap init"\n$/);
      assert.equal(JSON.parse(runCrap([...command, '--json'], { cwd: path.join(repo, 'sub') }).stdout).error.code, 'store.missing');
    }
    assert.deepEqual(filesIn(repo).sort(), ['.git', 'sub']);
    // The repository root itself is searched before the walk stops, and a .git file (a worktree) is a boundary too.
    fs.mkdirSync(path.join(repo, 'crap', 'piss'), { recursive: true });
    fs.writeFileSync(path.join(repo, 'crap', 'config.json'), CONFIG);
    assert.equal(runCrap(['check'], { cwd: path.join(repo, 'sub') }).status, 0);
    fs.rmSync(path.join(repo, 'crap'), { recursive: true });
    fs.rmSync(path.join(repo, '.git'), { recursive: true });
    fs.writeFileSync(path.join(repo, '.git'), 'gitdir: elsewhere\n');
    assert.equal(runCrap(['check'], { cwd: path.join(repo, 'sub') }).status, 2);
  } finally { store.cleanup(); }
});

test('store.missing without a project names no machine path', () => {
  const root = tmpRoot('crap-nopath-');
  try {
    const r = runCrap(['check'], { cwd: root });
    assert.equal(r.status, 2);
    assert.doesNotMatch(r.stderr, /[A-Za-z]:[\\/]|\/(tmp|var|home|Users)\b|\\\\/);
    assert.ok(!r.stderr.includes(path.basename(root)));
    const json = JSON.parse(runCrap(['check', '--json'], { cwd: root }).stdout);
    assert.doesNotMatch(json.error.message, /[A-Za-z]:[\\/]|\/(tmp|var|home|Users)\b/);
  } finally { removeTmp(root); }
});

test('an explicit argument is used as given and never searched upwards', () => {
  const store = makeStore({ records: [{ id: 'CRAP-0101' }] });
  try {
    const sub = path.join(store.root, 'sub');
    fs.mkdirSync(sub);
    const r = runCrap(['check', sub], { cwd: store.root });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /^crap: no crap\/ folder in .*sub; create one with "crap init"\n$/);
    assert.equal(runCrap(['check', store.root], { cwd: sub }).status, 0);
    assert.equal(runCrap(['check', 'crap'], { cwd: store.root }).status, 0);
  } finally { store.cleanup(); }
});

for (const [name, setup] of [
  ['config.json only', (dir) => fs.writeFileSync(path.join(dir, 'config.json'), CONFIG)],
  ['a piss folder only', (dir) => fs.mkdirSync(path.join(dir, 'piss'))],
]) {
  test(`a store folder given as the argument works when it holds ${name}`, () => {
    const root = tmpRoot('crap-bare-');
    try {
      const dir = path.join(root, 'crap');
      fs.mkdirSync(dir);
      setup(dir);
      assert.match(runCrap(['check', dir]).stdout, /0 records, no problems/);
      assert.match(runCrap(['check', root]).stdout, /0 records, no problems/);
      const made = runCrap(['new', 'piss', 'A proposal', dir]);
      assert.equal(made.status, 0, made.stderr);
      assert.equal(filesIn(path.join(dir, 'piss')).length, 1);
      assert.equal(runCrap(['check', root, '--strict']).status, 0);
    } finally { removeTmp(root); }
  });
}

test('a search takes only a crap folder with config.json for a store, so notes in docs/crap/decisions are left alone', () => {
  const root = tmpRoot('crap-notes-');
  try {
    const notes = path.join(root, 'docs', 'crap', 'decisions');
    fs.mkdirSync(notes, { recursive: true });
    fs.writeFileSync(path.join(notes, 'meeting-notes.md'), '# Notes\n\nNot a record.\n');
    for (const command of [['check'], ['list'], ['new', 'piss', 'A proposal']]) {
      const r = runCrap(command, { cwd: path.join(root, 'docs') });
      assert.equal(r.status, 2, command.join(' '));
      assert.match(r.stderr, /"crap init"/);
    }
    assert.deepEqual(filesIn(notes), ['meeting-notes.md']);
    assert.equal(filesIn(path.join(root, 'docs', 'crap')).join(), 'decisions');
    // Named on the command line, the same folder is read.
    assert.equal(runCrap(['check', path.join(root, 'docs')]).status, 1);
  } finally { removeTmp(root); }
});

test('an empty crap/ folder is not a store, and a folder not named crap never is', () => {
  const root = tmpRoot('crap-notstore-');
  try {
    fs.mkdirSync(path.join(root, 'crap'));
    fs.mkdirSync(path.join(root, 'records', 'piss'), { recursive: true });
    assert.equal(runCrap(['check', root]).status, 2);
    assert.equal(runCrap(['check', path.join(root, 'records')]).status, 2);
    assert.equal(runCrap(['new', 'piss', 'A proposal', root]).status, 2);
    assert.deepEqual(filesIn(path.join(root, 'crap')), []);
  } finally { removeTmp(root); }
});

test('new creates a missing type folder in a store, but never the store', () => {
  const root = tmpRoot('crap-newfolder-');
  try {
    const decisions = path.join(root, 'crap', 'decisions');
    fs.mkdirSync(decisions, { recursive: true });
    fs.writeFileSync(path.join(root, 'crap', 'config.json'), CONFIG);
    const made = runCrap(['new', 'piss', 'The first proposal'], { cwd: root });
    assert.equal(made.status, 0, made.stderr);
    assert.equal(filesIn(path.join(root, 'crap', 'piss')).length, 1);
    const bare = tmpRoot('crap-nostore-');
    try {
      const refused = runCrap(['new', 'piss', 'A proposal'], { cwd: bare });
      assert.equal(refused.status, 2);
      assert.equal(refused.stdout, '');
      assert.match(refused.stderr, /"crap init"/);
      assert.deepEqual(filesIn(bare), ['.git']);
    } finally { removeTmp(bare); }
  } finally { removeTmp(root); }
});

test('a PISS with no argument and a decision with ./crap end up in one store', () => {
  const root = tmpRoot('crap-one-store-');
  try {
    assert.equal(runCrap(['init'], { cwd: root }).status, 0);
    const piss = runCrap(['new', 'piss', 'First proposal'], { cwd: root });
    assert.equal(piss.status, 0, piss.stderr);
    const decision = runCrap(['new', 'crap', 'First decision', './crap'], { cwd: root });
    assert.equal(decision.status, 0, decision.stderr);
    assert.deepEqual(filesIn(path.join(root, 'crap')).sort(), ['README.md', 'config.json', 'decisions', 'evidence', 'piss', 'sigh', 'snitch']);
    assert.equal(filesIn(path.join(root, 'crap', 'decisions')).length, 1);
    assert.equal(filesIn(path.join(root, 'crap', 'piss')).length, 1);
    assert.match(runCrap(['check', '--strict'], { cwd: root }).stdout, /2 records, no problems/);
  } finally { removeTmp(root); }
});

// Nested stores: a check of the project does not read the stores below it, and says so; --all reads them.
const withPackage = () => makeStore({
  records: [{ id: 'CRAP-0101' }],
  files: { 'packages/a/crap/config.json': CONFIG, 'packages/a/crap/piss/PISS-0001-x.md': '---\nid: PISS-0001\n---\n' },
});

test('a store below the project is reported as store.nested, and checked on its own', () => {
  const store = withPackage();
  try {
    const r = runCrap(['check'], { cwd: store.root });
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /packages[\\/]a[\\/]crap {2}warning: another store, which this check does not read; check it with "crap check packages\/a" or use --all \[store\.nested\]/);
    assert.match(r.stdout, /0 errors, 1 warning in 1 records/);
    const json = JSON.parse(runCrap(['check', '--json'], { cwd: store.root }).stdout);
    assert.deepEqual(json.problems.map((p) => [p.code, p.severity, p.file]), [['store.nested', 'warning', 'packages/a/crap']]);
    assert.equal(runCrap(['check', '--strict'], { cwd: store.root }).status, 1);
    assert.equal(runCrap(['check', '--links'], { cwd: store.root }).status, 0);
    // The package's own store has an error that the root check did not see.
    const own = runCrap(['check'], { cwd: path.join(store.root, 'packages', 'a') });
    assert.equal(own.status, 1, own.stdout);
    assert.match(own.stdout, /schema\.invalid|parse\.frontmatter/);
    assert.equal(runCrap(['check', 'packages/a'], { cwd: store.root }).status, 1);
  } finally { store.cleanup(); }
});

test('check --all validates every nested store, with paths relative to the current folder, and warns about none of them', () => {
  const store = withPackage();
  try {
    const r = runCrap(['check', '--all'], { cwd: store.root });
    assert.equal(r.status, 1, r.stdout);
    assert.doesNotMatch(r.stdout, /store\.nested/);
    assert.match(r.stdout, /packages[\\/]a[\\/]crap[\\/]piss[\\/]PISS-0001-x\.md/);
    const all = JSON.parse(runCrap(['check', '--all', '--links', '--json'], { cwd: store.root }).stdout);
    assert.equal(all.records, 2);
    assert.deepEqual([...new Set(all.problems.map((p) => p.file))], ['packages/a/crap/piss/PISS-0001-x.md']);
    // Once the package's record is valid, every store is clean, and --strict agrees.
    fs.rmSync(path.join(store.root, 'packages', 'a', 'crap', 'piss', 'PISS-0001-x.md'));
    const clean = runCrap(['check', '--all', '--links', '--strict'], { cwd: store.root });
    assert.equal(clean.status, 0, clean.stdout);
    assert.match(clean.stdout, /1 records, no problems, all links resolve/);
  } finally { store.cleanup(); }
});

test('the nested search skips node_modules, folders with their own .git, and folders that are not stores', () => {
  const store = makeStore({
    records: [{ id: 'CRAP-0101' }],
    files: {
      'node_modules/pkg/crap/config.json': CONFIG,
      '.worktrees/x/.git': 'gitdir: elsewhere\n', '.worktrees/x/crap/config.json': CONFIG,
      'vendor/lib/.git/HEAD': 'ref: refs/heads/main\n', 'vendor/lib/crap/config.json': CONFIG,
      'docs/crap/decisions/notes.md': '# Notes\n',
    },
  });
  try {
    const r = runCrap(['check', '--strict'], { cwd: store.root });
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /1 records, no problems/);
  } finally { store.cleanup(); }
});
