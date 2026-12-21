// Verification grounding: a verified inference must lead, through "evidence:" alone, to live evidence that was not inferred.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { checkRecords, checkStore, loadStore } from '../lib/records.mjs';
import { makeStore, runCrap } from './helpers.mjs';

function check(records) {
  const store = makeStore({ records });
  try {
    return checkRecords(store.crapDir).problems;
  } finally { store.cleanup(); }
}
const problems = (records) => check(records).map((p) => [p.code, p.id]);

// A claim that needs grounding, and evidence of each kind.
const claim = (evidence, extra = {}) => ({ id: 'PISS-0101', origin: 'inferred', verification: 'verified', evidence, ...extra });
const observed = (id, extra = {}) => ({ id, origin: 'observed', ...extra });
const inferred = (id, evidence, extra = {}) => ({ id, origin: 'inferred', verification: 'verified', evidence, ...extra });

test('a record cannot cite itself as evidence', () => {
  assert.deepEqual(problems([inferred('EV-0101', ['EV-0101'])]), [['evidence.self', 'EV-0101'], ['verification.grounding', 'EV-0101']]);
  const [, grounding] = check([inferred('EV-0101', ['EV-0101'])]);
  assert.match(grounding.message, /\(EV-0101 is this record\)/);
  // An observed record citing itself needs no grounding, but the citation is still wrong.
  assert.deepEqual(problems([observed('EV-0101', { evidence: ['EV-0101'] })]), [['evidence.self', 'EV-0101']]);
});

test('two inferences citing each other ground neither', () => {
  assert.deepEqual(problems([inferred('EV-0101', ['EV-0102']), inferred('EV-0102', ['EV-0101'])]),
    [['verification.grounding', 'EV-0101'], ['verification.grounding', 'EV-0102']]);
});

test('a loop of three records of inferred, derived and unknown origin grounds none of them', () => {
  const records = [
    inferred('EV-0101', ['EV-0102']),
    { id: 'EV-0102', origin: 'derived', verification: 'verified', evidence: ['EV-0103'] },
    { id: 'EV-0103', origin: 'unknown', verification: 'partially-verified', evidence: ['EV-0101'] },
  ];
  assert.deepEqual(problems(records), [['verification.grounding', 'EV-0101'], ['verification.grounding', 'EV-0102'], ['verification.grounding', 'EV-0103']]);
});

test('withdrawn, superseded, refuted or disputed evidence grounds nothing', () => {
  for (const [extra, reason] of [
    [{ status: 'withdrawn' }, 'is withdrawn'],
    [{ status: 'superseded', superseded_by: 'EV-0102' }, 'is superseded'],
    [{ verification: 'refuted' }, 'is refuted'],
    [{ verification: 'disputed' }, 'is disputed'],
  ]) {
    const records = [claim(['EV-0101']), observed('EV-0101', extra)];
    if (extra.superseded_by) records.push(observed('EV-0102', { supersedes: ['EV-0101'] }));
    const found = check(records);
    assert.deepEqual(found.map((p) => [p.code, p.id]), [['verification.grounding', 'PISS-0101']], reason);
    assert.match(found[0].message, new RegExp(`\\(EV-0101 ${reason}\\)`));
  }
  // Any one live citation is enough.
  assert.deepEqual(problems([claim(['EV-0101', 'EV-0102']), observed('EV-0101', { status: 'withdrawn' }), observed('EV-0102')]), []);
});

test('only "evidence:" supports a claim; "refs:" does not', () => {
  assert.deepEqual(problems([claim([], { refs: ['EV-0101'] }), observed('EV-0101')]), [['verification.evidence', 'PISS-0101']]);
  // An unverified inference in "evidence:" and observed evidence in "refs:" leave the claim ungrounded.
  const records = [claim(['EV-0102'], { refs: ['EV-0101'] }), observed('EV-0101'), { id: 'EV-0102', origin: 'inferred', refs: ['EV-0101'] }];
  assert.deepEqual(problems(records), [['verification.grounding', 'PISS-0101']]);
  assert.match(check(records)[0].message, /\(EV-0102 is inferred and leads to no such evidence\)/);
});

test('a chain from an inference through derived evidence to current observed evidence is grounded', () => {
  const chain = [claim(['EV-0101']), { id: 'EV-0101', origin: 'derived', verification: 'partially-verified', evidence: ['EV-0102'] }, observed('EV-0102', { verification: 'verified' })];
  assert.deepEqual(problems(chain), []);
  // Documented and human-specified evidence ground a claim too.
  for (const origin of ['documented', 'human-specified']) assert.deepEqual(problems([claim(['EV-0101']), { id: 'EV-0101', origin }]), [], origin);
  // A withdrawn link breaks the chain.
  chain[1] = { ...chain[1], status: 'withdrawn' };
  assert.deepEqual(problems(chain), [['verification.grounding', 'PISS-0101']]);
});

test('a proposal marked verified without evidence is a warning, whatever its origin', () => {
  const store = makeStore({ records: [{ id: 'PISS-0101', origin: 'observed', verification: 'verified' }] });
  try {
    assert.deepEqual(checkRecords(store.crapDir).problems.map((p) => [p.code, p.severity, p.id]), [['verification.uncited', 'warning', 'PISS-0101']]);
    assert.equal(runCrap(['check', store.root]).status, 0);
    assert.equal(runCrap(['check', store.root, '--strict']).status, 1);
  } finally { store.cleanup(); }
  // An inferred proposal gets the error instead of the warning.
  assert.deepEqual(problems([{ id: 'PISS-0101', verification: 'verified' }]), [['verification.evidence', 'PISS-0101']]);
  // Evidence records are the evidence, so observed evidence marked verified is not warned about.
  assert.deepEqual(problems([observed('EV-0101', { verification: 'verified' })]), []);
});

test('nothing is grounded through an ambiguous evidence id', () => {
  const records = [claim(['EV-0101']), { id: 'EV-0101', origin: 'derived', evidence: ['EV-0102'] }, observed('EV-0102', { title: 'One' }), observed('EV-0102', { title: 'Two' })];
  assert.deepEqual(problems(records), [['id.duplicate', 'EV-0102'], ['verification.grounding', 'PISS-0101'], ['ref.ambiguous', 'EV-0101']]);
  assert.deepEqual(problems([claim(['EV-0102']), observed('EV-0102', { title: 'One' }), observed('EV-0102', { title: 'Two' })]),
    [['id.duplicate', 'EV-0102'], ['ref.ambiguous', 'PISS-0101'], ['verification.grounding', 'PISS-0101']]);
});

test('a chain of 5,000 verified derived records ending in observed evidence is grounded, in linear time', () => {
  const n = 5000;
  const id = (i) => `EV-${String(i).padStart(4, '0')}`;
  const records = Array.from({ length: n }, (_, i) => ({ id: id(i + 1), origin: 'derived', verification: 'verified', evidence: [id(i + 2)] }));
  records.push(observed(id(n + 1)));
  const store = makeStore({ records });
  try {
    const loaded = loadStore(store.crapDir);
    const start = performance.now();
    assert.deepEqual(checkStore(loaded).problems, []);
    // A loose bound: each record is visited once. Visiting the whole remaining chain per claim took seconds.
    assert.ok(performance.now() - start < 3000, `checkStore took ${Math.round(performance.now() - start)} ms`);
    // Withdrawing the observed end leaves every record in the chain ungrounded.
    loaded.byId.get(id(n + 1)).data.status = 'withdrawn';
    assert.equal(checkStore(loaded).problems.filter((p) => p.code === 'verification.grounding').length, n);
  } finally { store.cleanup(); }
});
