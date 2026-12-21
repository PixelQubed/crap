// Each command accepts only its own options, in either form, and never reads an option or its value as a positional argument.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseRecord } from '../lib/frontmatter.mjs';
import { makeStore, runCrap } from './helpers.mjs';

/** Every entry under a folder, relative to it, with / separators. */
const entries = (dir) => fs.readdirSync(dir, { recursive: true }).map((f) => f.split(path.sep).join('/')).sort();
const created = (store, r) => parseRecord(fs.readFileSync(path.resolve(store.root, r.stdout.trim()), 'utf8')).data;

test('--classification=restricted sets the classification', () => {
  const store = makeStore();
  try {
    const r = runCrap(['new', 'crap', 'A restricted decision', '--classification=restricted'], { cwd: store.root });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(created(store, r).classification, 'restricted');
  } finally { store.cleanup(); }
});

test('a misspelt option is a usage error, and its value is not taken for the project', () => {
  const store = makeStore();
  try {
    const before = entries(store.root);
    const r = runCrap(['new', 'crap', 'A decision', '--classificaton', 'restricted'], { cwd: store.root });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /^crap: unknown option "--classificaton" for "crap new"/);
    assert.deepEqual(entries(store.root), before);
    assert.equal(fs.existsSync(path.join(store.root, 'restricted')), false);
  } finally { store.cleanup(); }
});

test('options belong to their command, and flags take no value', () => {
  const store = makeStore();
  try {
    for (const args of [['check', '--status', 'open'], ['check', '--link'], ['list', '--links'], ['inspect', 'EV-0101', '--by', 'human'], ['check', '--json=yes'], ['check', '-x']]) {
      const r = runCrap(args, { cwd: store.root });
      assert.equal(r.status, 2, args.join(' '));
      assert.match(r.stderr, /^crap: .+\n$/, args.join(' '));
    }
    const json = runCrap(['check', '--bogus', '--json'], { cwd: store.root });
    assert.equal(json.status, 2);
    assert.equal(JSON.parse(json.stdout).error.code, 'usage');
  } finally { store.cleanup(); }
});

test('after "--", a title that starts with "--" is a title', () => {
  const store = makeStore();
  try {
    const r = runCrap(['new', 'crap', '--', '--force x'], { cwd: store.root });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(created(store, r).title, '--force x');
    const without = runCrap(['new', 'crap', '--force x'], { cwd: store.root });
    assert.equal(without.status, 2);
  } finally { store.cleanup(); }
});

test('--status takes its value in either form, and without one is a usage error', () => {
  const store = makeStore({ records: [{ id: 'CRAP-0101', title: 'Open question' }, { id: 'CRAP-0102', title: 'Settled', status: 'accepted', authority: 'SIGH-0101' }, { id: 'SIGH-0101', kind: 'acceptance' }] });
  try {
    const spaced = runCrap(['list', '--status', 'accepted'], { cwd: store.root });
    const joined = runCrap(['list', '--status=accepted'], { cwd: store.root });
    assert.equal(spaced.status, 0, spaced.stderr);
    assert.equal(joined.stdout, spaced.stdout);
    assert.match(spaced.stdout, /^CRAP-0102 +accepted/);
    assert.equal(spaced.stdout.trim().split('\n').length, 1);
    const missing = runCrap(['list', '--status'], { cwd: store.root });
    assert.equal(missing.status, 2);
    assert.match(missing.stderr, /^crap: --status needs a value\n$/);
  } finally { store.cleanup(); }
});

test('a value equal to a command name is a value', () => {
  const store = makeStore({ config: { classifications: ['list', 'check'], publishable: ['list'] } });
  try {
    const r = runCrap(['new', '--classification', 'check', 'crap', 'A decision'], { cwd: store.root });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(created(store, r).classification, 'check');
    const list = runCrap(['list', '--status', 'new'], { cwd: store.root });
    assert.equal(list.status, 0, list.stderr);
    assert.equal(list.stdout, '');
  } finally { store.cleanup(); }
});

test('a record type or command named after an object property is refused, not a crash', () => {
  const store = makeStore();
  try {
    const n = runCrap(['new', 'constructor', 'A title'], { cwd: store.root });
    assert.equal(n.status, 2);
    assert.match(n.stderr, /^crap: usage: crap new/);
    // Not a type, so it is the project, which has no crap/ folder.
    const l = runCrap(['list', 'toString'], { cwd: store.root });
    assert.equal(l.status, 2);
    assert.match(l.stderr, /no crap\/ folder/);
    assert.equal(runCrap(['__proto__'], { cwd: store.root }).status, 2);
  } finally { store.cleanup(); }
});
