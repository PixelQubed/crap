// inspect lists only the records whose reference fields name the record.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { edges } from '../lib/records.mjs';
import { makeStore, runCrap } from './helpers.mjs';

test('a title equal to an id is not a reference; a refs entry is', () => {
  const store = makeStore({
    records: [
      { id: 'PISS-0101', title: 'Keep an index' },
      { id: 'EV-0101', title: 'PISS-0101' },
      { id: 'EV-0102', title: 'Index benchmark', refs: ['PISS-0101'] },
    ],
  });
  try {
    const r = runCrap(['inspect', 'PISS-0101'], { cwd: store.root });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim().split('\n').at(-1), 'referenced by: EV-0102');
  } finally { store.cleanup(); }
});

test('edges yields reference fields only, and not authority: none', () => {
  const data = { id: 'CRAP-0101', title: 'SIGH-0001', by: 'EV-0001', authority: 'none', refs: ['PISS-0001'], evidence: ['EV-0002'], superseded_by: 'CRAP-0102', challenger: 'agent' };
  assert.deepEqual([...edges(data)], [{ field: 'refs', target: 'PISS-0001' }, { field: 'evidence', target: 'EV-0002' }, { field: 'superseded_by', target: 'CRAP-0102' }]);
  assert.deepEqual([...edges({ authority: 'SIGH-0001', declassified_by: 'SIGH-0002', promoted_to: 'CRAP-0001', derived_from: ['EV-0001'], supersedes: ['CRAP-0002'] })].map((e) => e.field),
    ['derived_from', 'supersedes', 'promoted_to', 'declassified_by', 'authority']);
});
