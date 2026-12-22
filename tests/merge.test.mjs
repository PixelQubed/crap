// Two branches that each pass check can merge cleanly into a tree that does not. check must judge the merged tree.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkRecords } from '../lib/records.mjs';
import { makeStore, writeRecord, gitFixture, runCrap, decidesEntry } from './helpers.mjs';

const codes = (crapDir) => checkRecords(crapDir).problems.map((p) => [p.code, p.id]);

/**
 * Commit `base`, then write `ours` on main and `theirs` on another branch, checking that each tip passes,
 * and merge the branch into main with a two-parent merge commit. Returns the problems on the merged tree.
 * `config` is written to crap/config.json (default: the default configuration, format 0).
 */
function mergeCase({ base, ours, theirs, config }) {
  const store = makeStore({ records: base, config });
  try {
    const git = gitFixture(store.root);
    assert.equal(git.commit('base').status, 0);
    assert.equal(git.branch('theirs').status, 0);
    for (const [branch, records] of [['main', ours], ['theirs', theirs]]) {
      assert.equal(git.checkout(branch).status, 0);
      for (const r of records) writeRecord(store.crapDir, r);
      assert.deepEqual(codes(store.crapDir), [], `the ${branch} tip passes check`);
      assert.equal(git.commit(branch).status, 0);
    }
    assert.equal(git.checkout('main').status, 0);
    const merged = git.merge('theirs');
    assert.equal(merged.status, 0, merged.stdout + merged.stderr);
    assert.equal(git.git('rev-list', '--parents', '-n', '1', 'HEAD').stdout.trim().split(' ').length, 3, 'a two-parent merge');
    assert.equal(runCrap(['check', store.root]).status, 1, 'check fails on the merged tree');
    return codes(store.crapDir);
  } finally { store.cleanup(); }
}

test('disclosure: one branch declassifies a summary, the other revokes the declassifier', () => {
  const sigh = { id: 'SIGH-0101', kind: 'acceptance' };
  assert.deepEqual(mergeCase({
    base: [{ id: 'EV-0101', classification: 'restricted' }, sigh],
    ours: [{ id: 'CRAP-0101', derived_from: ['EV-0101'], declassified_by: 'SIGH-0101' }],
    theirs: [{ ...sigh, status: 'revoked' }],
  }), [['declassification.revoked', 'CRAP-0101']]);
});

test('evidence: one branch verifies a derived claim, the other withdraws its only evidence', () => {
  const claim = { id: 'PISS-0101', origin: 'derived' };
  assert.deepEqual(mergeCase({
    base: [{ id: 'EV-0101', origin: 'observed' }, claim],
    ours: [{ ...claim, verification: 'verified', evidence: ['EV-0101'] }],
    theirs: [{ id: 'EV-0101', origin: 'observed', status: 'withdrawn' }],
  }), [['verification.grounding', 'PISS-0101']]);
});

test('replacement: each branch supersedes one record by the other, and the merge forms a loop', () => {
  // "supersedes" is written before "refs" and "superseded_by" after it, so the two branches edit lines Git can merge.
  const ev = (id, other, { replaced = false, replaces = false } = {}) => ({
    id, status: replaced ? 'superseded' : 'current', supersedes: replaces ? [other] : [], refs: [], ...(replaced ? { superseded_by: other } : {}),
  });
  assert.deepEqual(mergeCase({
    base: [ev('EV-0101', 'EV-0102'), ev('EV-0102', 'EV-0101')],
    ours: [ev('EV-0101', 'EV-0102', { replaced: true }), ev('EV-0102', 'EV-0101', { replaces: true })],
    theirs: [ev('EV-0102', 'EV-0101', { replaced: true }), ev('EV-0101', 'EV-0102', { replaces: true })],
  }), [['lineage.cycle', 'EV-0101']]);
});

test('authority (control): one branch accepts a decision, the other revokes its authority', () => {
  const sigh = { id: 'SIGH-0101', kind: 'acceptance', decides: [decidesEntry('CRAP-0101')] };
  assert.deepEqual(mergeCase({
    base: [{ id: 'CRAP-0101' }, sigh],
    ours: [{ id: 'CRAP-0101', status: 'accepted', authority: 'SIGH-0101' }],
    theirs: [{ ...sigh, status: 'revoked' }],
  }), [['authority.revoked', 'CRAP-0101']]);
});

// Approval binding. Each branch passes on its own and Git merges them without a conflict, because one branch edits the
// front matter and the other the Decision section. The merged tree holds an accepted decision whose text was never accepted.

test('binding: one branch accepts text V1, the other rewrites the Decision section to V2', () => {
  const V1 = 'Use SQLite on the local disk.';
  const V2 = 'Use a hosted multi-tenant database operated by a third party.';
  const draft = { id: 'CRAP-0101', title: 'Choose the database', sections: { Decision: V1 } };
  assert.deepEqual(mergeCase({
    config: { format: 1 },
    base: [draft],
    ours: [{ ...draft, status: 'accepted', authority: 'SIGH-0101' }, { id: 'SIGH-0101', kind: 'acceptance', decides: [decidesEntry('CRAP-0101', V1)] }],
    theirs: [{ ...draft, sections: { Decision: V2 } }],
  }), [['binding.digest', 'CRAP-0101']]);
});

test('binding: one branch accepts a 7-day retention, the other changes it to 365 days; the acceptance names the right ID', () => {
  const text = (days) => `Keep audit logs for ${days} days, then delete them.`;
  const draft = { id: 'CRAP-0101', title: 'Set the log retention', sections: { Decision: text(7) } };
  assert.deepEqual(mergeCase({
    config: { format: 1 },
    base: [draft],
    ours: [{ ...draft, status: 'accepted', authority: 'SIGH-0101' }, { id: 'SIGH-0101', kind: 'acceptance', refs: ['CRAP-0101'], decides: [decidesEntry('CRAP-0101', text(7))] }],
    theirs: [{ ...draft, sections: { Decision: text(365) } }],
  }), [['binding.digest', 'CRAP-0101']]);
});
