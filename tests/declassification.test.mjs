// Declassification: the SIGH record named in "declassified_by:" must be a human decision that is still in force.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkRecords } from '../lib/records.mjs';
import { makeStore, runCrap } from './helpers.mjs';

// A public summary derived from restricted evidence, which needs a declassification.
const restricted = { id: 'EV-0101', classification: 'restricted' };
const summary = { id: 'CRAP-0101', derived_from: ['EV-0101'], declassified_by: 'SIGH-0101' };

function problems(records) {
  const store = makeStore({ records });
  try {
    return checkRecords(store.crapDir).problems.map((p) => [p.code, p.severity, p.id]);
  } finally { store.cleanup(); }
}

test('a revoked, objective or constraint declassifier fails', () => {
  assert.deepEqual(problems([summary, restricted, { id: 'SIGH-0101', kind: 'acceptance', status: 'revoked' }]), [['declassification.revoked', 'error', 'CRAP-0101']]);
  for (const kind of ['objective', 'constraint'])
    assert.deepEqual(problems([summary, restricted, { id: 'SIGH-0101', kind }]), [['declassification.kind', 'error', 'CRAP-0101']], kind);
});

test('a record cannot declassify itself', () => {
  const self = { id: 'SIGH-0101', kind: 'acceptance', derived_from: ['EV-0101'], declassified_by: 'SIGH-0101' };
  assert.deepEqual(problems([self, restricted]), [['declassification.self', 'error', 'SIGH-0101']]);
});

test('a superseded declassifier is a warning: exit 0, and exit 1 with --strict', () => {
  const store = makeStore({ records: [summary, restricted,
    { id: 'SIGH-0101', kind: 'acceptance', status: 'superseded', superseded_by: 'SIGH-0102' },
    { id: 'SIGH-0102', kind: 'acceptance', supersedes: ['SIGH-0101'] }] });
  try {
    assert.deepEqual(checkRecords(store.crapDir).problems.map((p) => [p.code, p.severity, p.id]), [['declassification.superseded', 'warning', 'CRAP-0101']]);
    const plain = runCrap(['check', store.root]);
    assert.equal(plain.status, 0, plain.stdout);
    assert.match(plain.stdout, /declassified_by: SIGH-0101 was superseded by SIGH-0102/);
    assert.equal(runCrap(['check', store.root, '--strict']).status, 1);
  } finally { store.cleanup(); }
});

test('an active acceptance declassifies', () => {
  assert.deepEqual(problems([summary, restricted, { id: 'SIGH-0101', kind: 'acceptance' }]), []);
});

test('a public record may refer to restricted evidence without deriving from it', () => {
  assert.deepEqual(problems([{ id: 'CRAP-0101', refs: ['EV-0101'], evidence: ['EV-0101'] }, restricted]), []);
});

test('a missing or ambiguous declassifier still fails, with its reference problem only', () => {
  assert.deepEqual(problems([{ ...summary, declassified_by: 'SIGH-0404' }, restricted]), [['ref.missing', 'error', 'CRAP-0101']]);
  assert.deepEqual(problems([summary, restricted, { id: 'SIGH-0101', kind: 'acceptance', title: 'One' }, { id: 'SIGH-0101', kind: 'acceptance', title: 'Two' }]),
    [['id.duplicate', 'error', 'SIGH-0101'], ['ref.ambiguous', 'error', 'CRAP-0101']]);
});

test('every deciding kind can declassify', () => {
  for (const kind of ['decision', 'delegation', 'review', 'override', 'acceptance', 'rejection'])
    assert.deepEqual(problems([summary, restricted, { id: 'SIGH-0101', kind }]), [], kind);
});

test('a superseded objective fails on its kind, not with the superseded warning', () => {
  assert.deepEqual(problems([summary, restricted,
    { id: 'SIGH-0101', kind: 'objective', status: 'superseded', superseded_by: 'SIGH-0102' },
    { id: 'SIGH-0102', kind: 'objective', supersedes: ['SIGH-0101'] }]), [['declassification.kind', 'error', 'CRAP-0101']]);
});
