// Authority: which SIGH kinds can accept or reject a decision, and which records may name an authority at all.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkRecords } from '../lib/records.mjs';
import { makeStore } from './helpers.mjs';

const KINDS = ['objective', 'constraint', 'decision', 'delegation', 'override', 'review', 'acceptance', 'rejection'];

/** The [code, id] of every problem in a store built from `records`. */
function problems(records) {
  const store = makeStore({ records });
  try {
    return checkRecords(store.crapDir).problems.map((p) => [p.code, p.id]);
  } finally { store.cleanup(); }
}

test('an accepted or rejected decision fails only on a kind that cannot decide or that has the opposite outcome', () => {
  for (const status of ['accepted', 'rejected']) for (const kind of KINDS) {
    const got = problems([{ id: 'CRAP-0101', status, authority: 'SIGH-0101' }, { id: 'SIGH-0101', kind }]);
    let expected = [];
    if (['objective', 'constraint'].includes(kind)) expected = [['authority.kind', 'CRAP-0101']];
    else if ((status === 'accepted' && kind === 'rejection') || (status === 'rejected' && kind === 'acceptance')) expected = [['authority.polarity', 'CRAP-0101']];
    assert.deepEqual(got, expected, `${status} decision, ${kind} authority`);
  }
});

test('a revoked authority is reported as revoked, whatever its kind', () => {
  assert.deepEqual(problems([{ id: 'CRAP-0101', status: 'accepted', authority: 'SIGH-0101' }, { id: 'SIGH-0101', kind: 'rejection', status: 'revoked' }]), [['authority.revoked', 'CRAP-0101']]);
});

test('"authority:" on any record that is not a decision is an error, even "none"', () => {
  for (const id of ['PISS-0101', 'SNITCH-0101', 'SIGH-0102', 'EV-0101']) for (const authority of ['SIGH-0101', 'none']) {
    assert.deepEqual(problems([{ id, authority }, { id: 'SIGH-0101', kind: 'acceptance' }]), [['authority.placement', id]], `${id} with authority ${authority}`);
  }
});

test('valid delegations still pass', () => {
  const delegation = { id: 'SIGH-0101', kind: 'delegation' };
  // An agent accepts a decision inside a delegated scope.
  assert.deepEqual(problems([{ id: 'CRAP-0101', status: 'accepted', authority: 'SIGH-0101' }, delegation]), []);
  // A delegation can also reject, and a proposed decision can cite one as context.
  assert.deepEqual(problems([{ id: 'CRAP-0101', status: 'rejected', authority: 'SIGH-0101' }, delegation]), []);
  assert.deepEqual(problems([{ id: 'CRAP-0101', authority: 'SIGH-0101' }, delegation]), []);
});
