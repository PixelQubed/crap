// Tests for the shared helpers in helpers.mjs, which later regression tests build on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { packageRoot } from '../lib/records.mjs';
import { makeStore, runCrap, gitFixture, renderRecord, writeRecord } from './helpers.mjs';

test('a default record of every type passes crap check', () => {
  const store = makeStore({ records: [{ type: 'decision' }, { type: 'proposal' }, { type: 'challenge' }, { type: 'authority' }, { type: 'evidence' }] });
  try {
    assert.deepEqual(Object.keys(store.paths), ['CRAP-0001', 'PISS-0001', 'SNITCH-0001', 'SIGH-0001', 'EV-0001']);
    const r = runCrap(['check'], { cwd: store.root });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /5 records, no problems/);
  } finally { store.cleanup(); }
});

test('an accepted decision citing its approval, with config and evidence, passes', () => {
  const store = makeStore({
    config: { classifications: ['public', 'project'], publishable: ['public'] },
    records: [
      { id: 'SIGH-0101', kind: 'acceptance', title: 'Owner accepts' },
      { id: 'CRAP-0101', title: 'Use a cache', status: 'accepted', authority: 'SIGH-0101', proposed_by: ['human', 'agent'], refs: ['EV-0101'], sections: { Decision: 'Use a cache.' } },
      { id: 'EV-0101', verification: 'verified' },
    ],
  });
  try {
    assert.match(fs.readFileSync(store.paths['CRAP-0101'], 'utf8'), /^---\nid: CRAP-0101\ntype: decision\ntitle: Use a cache\nstatus: accepted\n/);
    const r = runCrap(['check', '--links'], { cwd: store.root });
    assert.equal(r.status, 0, r.stdout + r.stderr);
  } finally { store.cleanup(); }
});

test('a deliberately broken store fails with exit 1', () => {
  const store = makeStore({ records: [{ id: 'CRAP-0101', status: 'accepted' }, { id: 'EV-0101', classification: 'secret' }] });
  try {
    const r = runCrap(['check'], { cwd: store.root });
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /needs "authority:"/);
    assert.match(r.stdout, /classification "secret" is not in/);
  } finally { store.cleanup(); }
});

test('raw files, raw bodies and dropped fields reach disk as written', () => {
  const store = makeStore({
    records: [
      { id: 'EV-0101', body: '# no sections here\n' },
      { id: 'PISS-0101', origin: undefined },
      { id: 'SIGH-0101', title: '日本語', raw: 'not a record\n' },
    ],
    files: { 'crap/piss/lane-1/x.md': 'stray\n' },
  });
  try {
    assert.equal(fs.readFileSync(path.join(store.root, 'crap/piss/lane-1/x.md'), 'utf8'), 'stray\n');
    assert.equal(path.basename(store.paths['SIGH-0101']), 'SIGH-0101.md', 'an empty slug gives <id>.md');
    assert.equal(fs.readFileSync(store.paths['SIGH-0101'], 'utf8'), 'not a record\n');
    assert.doesNotMatch(fs.readFileSync(store.paths['PISS-0101'], 'utf8'), /origin:/);
    const r = runCrap(['check'], { cwd: store.root });
    assert.equal(r.status, 1);
    assert.match(r.stdout, /missing section "## Claim"/);
    assert.match(r.stdout, /origin is required/);
    assert.match(r.stdout, /a record must start with/);
  } finally { store.cleanup(); }
});

test('renderRecord needs a type it can work out', () => {
  assert.throws(() => renderRecord({ id: 'XYZ-0001' }), /cannot work out the record type/);
});

test('runCrap passes the working folder and reports exit codes without a shell', () => {
  const store = makeStore({ records: [{ type: 'evidence' }] });
  try {
    assert.equal(runCrap(['list'], { cwd: store.root }).stdout.split(/\s+/)[0], 'EV-0001');
    assert.equal(runCrap(['inspect', 'EV-9999'], { cwd: store.root }).status, 2);
    assert.equal(runCrap(['list'], { cwd: packageRoot }).status, 0);
  } finally { store.cleanup(); }
});

test('gitFixture branches, commits and merges two independent branches', () => {
  const store = makeStore({ records: [{ id: 'SIGH-0101', kind: 'acceptance' }] });
  try {
    const repo = gitFixture(store.root);
    assert.equal(repo.commit('base').status, 0);
    assert.equal(repo.branch('alpha').status, 0);
    assert.equal(repo.branch('beta').status, 0);
    for (const [name, id] of [['alpha', 'EV-0201'], ['beta', 'EV-0202']]) {
      assert.equal(repo.checkout(name).status, 0);
      writeRecord(store.crapDir, { id, type: 'evidence', title: `Evidence from ${name}` });
      assert.equal(repo.commit(`add ${id}`).status, 0);
    }
    assert.equal(repo.checkout('main').status, 0);
    assert.equal(repo.merge('alpha').status, 0);
    const merged = repo.merge('beta');
    assert.equal(merged.status, 0, merged.stderr);
    assert.match(repo.git('log', '--format=%an <%ae>', '-1').stdout, /^Fixture Owner <owner@localhost>$/m);
    assert.equal(repo.git('rev-list', '--count', 'main').stdout.trim(), '5');
    assert.equal(fs.readdirSync(path.join(store.crapDir, 'evidence')).length, 2);
  } finally { store.cleanup(); }
});

test('gitFixture refuses a folder outside the temporary folder', () => {
  assert.throws(() => gitFixture(packageRoot), /outside the temporary folder/);
  assert.equal(fs.existsSync(path.join(packageRoot, '.git/fixture-config')), false);
});
