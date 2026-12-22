// Lineage: supersession links a record to a successor of its own type, both sides agree, and there are no loops.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkRecords, search } from '../lib/records.mjs';
import { makeStore, decidesEntry } from './helpers.mjs';

function check(records) {
  const store = makeStore({ records });
  try {
    return checkRecords(store.crapDir).problems;
  } finally { store.cleanup(); }
}
const problems = (records) => check(records).map((p) => [p.code, p.id]);

/** A record replaced by `next`, which it names, and which names it back through `prev`. */
const replaced = (id, next, prev = []) => ({ id, status: 'superseded', superseded_by: next, ...(prev.length ? { supersedes: prev } : {}) });

test('a record cannot supersede itself', () => {
  assert.deepEqual(problems([replaced('EV-0101', 'EV-0101', ['EV-0101'])]), [['lineage.self', 'EV-0101']]);
  assert.deepEqual(problems([{ id: 'EV-0101', supersedes: ['EV-0101'] }]), [['lineage.self', 'EV-0101']]);
});

test('a loop of two or three records is reported once, with its ids', () => {
  const two = check([replaced('EV-0101', 'EV-0102', ['EV-0102']), replaced('EV-0102', 'EV-0101', ['EV-0101'])]);
  assert.deepEqual(two.map((p) => [p.code, p.id, p.message]), [['lineage.cycle', 'EV-0101', '"superseded_by:" forms a loop: EV-0101 -> EV-0102 -> EV-0101']]);
  const three = check([replaced('CRAP-0101', 'CRAP-0102', ['CRAP-0103']), replaced('CRAP-0102', 'CRAP-0103', ['CRAP-0101']), replaced('CRAP-0103', 'CRAP-0101', ['CRAP-0102'])]);
  assert.deepEqual(three.map((p) => [p.code, p.message]), [['lineage.cycle', '"superseded_by:" forms a loop: CRAP-0101 -> CRAP-0102 -> CRAP-0103 -> CRAP-0101']]);
});

test('a successor of another type fails', () => {
  assert.deepEqual(problems([replaced('CRAP-0101', 'EV-0101'), { id: 'EV-0101', supersedes: ['CRAP-0101'] }]),
    [['lineage.type', 'CRAP-0101'], ['lineage.type', 'EV-0101']]);
});

test('both sides of a supersession must agree', () => {
  // The successor does not name its predecessor.
  assert.deepEqual(problems([replaced('EV-0101', 'EV-0102'), { id: 'EV-0102' }]), [['lineage.mismatch', 'EV-0101']]);
  // The successor names a predecessor that is not superseded.
  assert.deepEqual(problems([{ id: 'EV-0101' }, { id: 'EV-0102', supersedes: ['EV-0101'] }]), [['lineage.mismatch', 'EV-0102']]);
  // The predecessor names another successor.
  const crossed = check([replaced('EV-0101', 'EV-0103'), { id: 'EV-0102', supersedes: ['EV-0101'] }, { id: 'EV-0103' }]);
  assert.deepEqual(crossed.map((p) => [p.code, p.id]), [['lineage.mismatch', 'EV-0101'], ['lineage.mismatch', 'EV-0102']]);
  assert.match(crossed[1].message, /supersedes: EV-0101, but EV-0101 names EV-0103 in "superseded_by:"/);
});

test('a proposed decision cannot retire an accepted one', () => {
  const owner = { id: 'SIGH-0101', kind: 'acceptance' };
  for (const status of ['proposed', 'rejected']) {
    const draft = { id: 'CRAP-0102', status, supersedes: ['CRAP-0101'], ...(status === 'rejected' ? { authority: 'SIGH-0102' } : {}) };
    const records = [replaced('CRAP-0101', 'CRAP-0102'), draft, owner, { id: 'SIGH-0102', kind: 'rejection', decides: [decidesEntry('CRAP-0102')] }];
    assert.deepEqual(problems(records), [['lineage.successor', 'CRAP-0101']], status);
  }
});

test('a valid chain passes', () => {
  const records = [
    { ...replaced('CRAP-0101', 'CRAP-0102'), authority: 'none' },
    replaced('CRAP-0102', 'CRAP-0103', ['CRAP-0101']),
    { id: 'CRAP-0103', status: 'accepted', authority: 'SIGH-0101', supersedes: ['CRAP-0102'] },
    { id: 'SIGH-0101', kind: 'acceptance', decides: [decidesEntry('CRAP-0103')] },
    replaced('EV-0101', 'EV-0102'),
    { id: 'EV-0102', supersedes: ['EV-0101'] },
    replaced('PISS-0101', 'PISS-0102'),
    { id: 'PISS-0102', supersedes: ['PISS-0101'] },
  ];
  assert.deepEqual(problems(records), []);
});

test('in a chain A to B to C where C is proposed, only B is flagged', () => {
  const records = [
    replaced('CRAP-0101', 'CRAP-0102'),
    replaced('CRAP-0102', 'CRAP-0103', ['CRAP-0101']),
    { id: 'CRAP-0103', supersedes: ['CRAP-0102'] },
  ];
  assert.deepEqual(problems(records), [['lineage.successor', 'CRAP-0102']]);
});

test('a loop reached through a tail is reported once', () => {
  const records = [
    replaced('EV-0101', 'EV-0102'),
    replaced('EV-0102', 'EV-0103', ['EV-0101', 'EV-0103']),
    replaced('EV-0103', 'EV-0102', ['EV-0102']),
  ];
  assert.deepEqual(check(records).map((p) => [p.code, p.id, p.message]), [['lineage.cycle', 'EV-0102', '"superseded_by:" forms a loop: EV-0102 -> EV-0103 -> EV-0102']]);
});

test('search() follows a chain of 100,000 records without overflowing the stack', () => {
  const n = 100000;
  const data = new Map(Array.from({ length: n }, (_, i) => [`N${i}`, i + 1 < n ? { superseded_by: `N${i + 1}` } : {}]));
  const chain = search('N0', ['superseded_by'], (id) => data.get(id));
  assert.equal(chain.reached.length, n - 1);
  assert.equal(chain.reached.at(-1), `N${n - 1}`);
  assert.equal(chain.cycle, null);
  // Closing the chain into a loop is found, with every id in it.
  data.get(`N${n - 1}`).superseded_by = 'N0';
  const loop = search('N0', ['superseded_by'], (id) => data.get(id));
  assert.equal(loop.cycle.length, n + 1);
  assert.deepEqual([loop.cycle[0], loop.cycle.at(-1)], ['N0', 'N0']);
});
