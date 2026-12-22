// Each rule reports its own code. Every error code that checking records can produce has a triggering case here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { checkRecords, CODES } from '../lib/records.mjs';
import { makeStore, decidesEntry } from './helpers.mjs';

const acceptance = (extra = {}) => ({ id: 'SIGH-0101', kind: 'acceptance', ...extra });
const accepted = { id: 'CRAP-0101', status: 'accepted', authority: 'SIGH-0101' };

// A store of format 1, where the binding and review rules are errors, not warnings.
const F1 = { format: 1 };
// A store that declares itself public.
const PUBLIC = { format: 1, classifications: ['public', 'project', 'confidential'], publishable: ['public'], public: true };

// [code, records, the message that rule gives, how many problems with that code the records have (default 1), config.json]
const CASES = [
  ['parse.frontmatter', [{ id: 'EV-0101', raw: 'no front matter\n' }], /a record must start with/],
  ['schema.invalid', [{ id: 'EV-0101', colour: 'brown' }], /colour is not a recognised field/],
  ['frontmatter.legacy', [{ id: 'EV-0101', title: "'Single quotes'" }], /single quotes are not part of CRAP front matter/, 1, F1],
  ['id.duplicate', [{ id: 'EV-0101', title: 'One' }, { id: 'EV-0101', title: 'Two' }], /duplicate id EV-0101/],
  ['id.folder', [{ id: 'CRAP-0101', type: 'decision', file: 'piss/CRAP-0101-x.md' }], /CRAP-0101 belongs in decisions\//, 2],
  ['id.folder', [{ id: 'EV-0101', type: 'proposal', file: 'evidence/EV-0101-x.md' }], /type "proposal" does not match its folder/],
  ['file.name', [{ id: 'EV-0101', file: 'evidence/EV-0199-x.md' }], /file name must be "EV-0101.md" or start with "EV-0101-"/],
  ['section.missing', [{ id: 'EV-0101', body: '# EV-0101\n' }], /missing section "## Claim"/, 3],
  ['ref.missing', [{ id: 'EV-0101', refs: ['PISS-0404'] }], /refs: PISS-0404 does not exist/],
  ['ref.ambiguous', [{ id: 'SIGH-0101', title: 'One' }, { id: 'SIGH-0101', title: 'Two' }, { id: 'EV-0101', refs: ['SIGH-0101'] }], /refs: SIGH-0101 is ambiguous/],
  ['ref.type', [accepted, { id: 'SIGH-0101', type: 'evidence', file: 'evidence/SIGH-0101-x.md' }], /authority: SIGH-0101 is not a SIGH record/],
  ['ref.type', [{ id: 'PISS-0101', status: 'promoted', promoted_to: 'CRAP-0101' }, { id: 'CRAP-0101', type: 'evidence', file: 'evidence/CRAP-0101-x.md' }], /promoted_to: CRAP-0101 is not a decision/],
  ['ref.type', [{ id: 'EV-0101', declassified_by: 'SIGH-0101' }, { id: 'SIGH-0101', type: 'evidence', file: 'evidence/SIGH-0101-x.md' }], /declassified_by: SIGH-0101 is not a SIGH record/],
  ['authority.missing', [{ id: 'CRAP-0101', status: 'accepted' }], /an accepted decision needs "authority:"/],
  ['authority.revoked', [accepted, acceptance({ status: 'revoked' })], /authority: SIGH-0101 was revoked/],
  ['authority.kind', [accepted, acceptance({ kind: 'objective' })], /SIGH-0101 is a objective; only/],
  ['authority.kind', [{ id: 'CRAP-0101', authority: 'SIGH-0101' }, acceptance()], /a proposed decision can cite only/],
  ['authority.polarity', [accepted, acceptance({ kind: 'rejection' })], /SIGH-0101 is a rejection, which cannot make a decision accepted/],
  ['schema.invalid', [{ id: 'EV-0101', authority: 'SIGH-0101' }, acceptance()], /authority is not a field of evidence records/],
  ['authority.superseded', [accepted, acceptance({ status: 'superseded', superseded_by: 'SIGH-0102', decides: [decidesEntry('CRAP-0101')] }), { id: 'SIGH-0102', kind: 'decision', supersedes: ['SIGH-0101'] }], /SIGH-0101 was superseded by SIGH-0102 on 2026-12-20, and the later of its date and this decision's, 2026-12-20, is not before it/, 1, F1],
  ['binding.missing', [accepted, acceptance()], /authority: SIGH-0101 does not name CRAP-0101 in "decides:"/, 1, F1],
  ['binding.digest', [accepted, acceptance({ decides: [`CRAP-0101@sha256:${'0'.repeat(64)}`] })], /SIGH-0101 accepted this decision's Decision section with digest sha256:0{64}, but the section now has sha256:[0-9a-f]{64}/, 1, F1],
  ['binding.form', [accepted, acceptance({ decides: ['CRAP-0101'] })], /decides: CRAP-0101 needs the digest of the Decision section it accepted/, 1, F1],
  ['binding.target', [{ id: 'PISS-0101' }, acceptance({ kind: 'decision', decides: ['PISS-0101'] })], /decides: PISS-0101 is a proposal record, not a decision/, 1, F1],
  ['declassification.self', [{ id: 'SIGH-0101', kind: 'acceptance', declassified_by: 'SIGH-0101' }], /a record cannot declassify itself/],
  ['declassification.revoked', [{ id: 'EV-0101', declassified_by: 'SIGH-0101' }, acceptance({ status: 'revoked' })], /declassified_by: SIGH-0101 was revoked/],
  ['declassification.kind', [{ id: 'EV-0101', declassified_by: 'SIGH-0101' }, acceptance({ kind: 'constraint' })], /SIGH-0101 is a constraint; only .* can declassify/],
  ['lineage.status', [{ id: 'EV-0101', status: 'superseded' }], /a superseded record needs "superseded_by:"/],
  ['lineage.self', [{ id: 'EV-0101', status: 'superseded', superseded_by: 'EV-0101', supersedes: ['EV-0101'] }], /a record cannot supersede itself/],
  ['lineage.cycle', [{ id: 'EV-0101', status: 'superseded', superseded_by: 'EV-0102', supersedes: ['EV-0102'] }, { id: 'EV-0102', status: 'superseded', superseded_by: 'EV-0101', supersedes: ['EV-0101'] }], /forms a loop: EV-0101 -> EV-0102 -> EV-0101/],
  ['lineage.type', [{ id: 'EV-0101', status: 'superseded', superseded_by: 'PISS-0101' }, { id: 'PISS-0101', supersedes: ['EV-0101'] }], /superseded_by: PISS-0101 is a proposal record/, 2],
  ['lineage.mismatch', [{ id: 'EV-0101', status: 'superseded', superseded_by: 'EV-0102' }, { id: 'EV-0102' }], /EV-0102 does not list EV-0101 in "supersedes:"/],
  ['lineage.successor', [{ id: 'CRAP-0101', status: 'superseded', superseded_by: 'CRAP-0102' }, { id: 'CRAP-0102', supersedes: ['CRAP-0101'] }], /CRAP-0102 is proposed; only an accepted decision can supersede/],
  ['lineage.status', [{ id: 'EV-0101', superseded_by: 'EV-0102' }, { id: 'EV-0102' }], /"superseded_by:" needs status superseded/],
  ['lineage.status', [{ id: 'PISS-0101', status: 'promoted' }], /a promoted proposal needs "promoted_to:"/],
  ['verification.evidence', [{ id: 'PISS-0101', verification: 'verified' }], /origin "inferred" cannot be verified without "evidence:"/],
  ['verification.evidence', [{ id: 'EV-0101', origin: 'unknown', verification: 'verified' }], /evidence of unknown origin cannot be verified/],
  ['evidence.self', [{ id: 'EV-0101', evidence: ['EV-0101'] }], /EV-0101 is this record; a record cannot be its own evidence/],
  ['verification.grounding', [{ id: 'PISS-0101', verification: 'verified', evidence: ['EV-0101'] }, { id: 'EV-0101', status: 'withdrawn' }], /its evidence leads to no current.*\(EV-0101 is withdrawn\)/],
  ['classification.unknown', [{ id: 'EV-0101', classification: 'secret' }], /classification "secret" is not in/],
  ['classification.inheritance', [{ id: 'CRAP-0101', derived_from: ['EV-0101'] }, { id: 'EV-0101', classification: 'restricted' }], /raise it or cite "declassified_by:"/],
  ['classification.recipients', [{ id: 'EV-0101', recipients: ['maintainers'] }], /"recipients:" restricts who may receive it/],
  ['publication.classification', [{ id: 'EV-0101', classification: 'confidential' }], /classification "confidential" is not publishable, and crap\/config\.json declares this store public/, 1, PUBLIC],
  ['publication.redaction', [{ id: 'EV-0101', sections: { Claim: 'Text.\n\n<!-- crap:redact -->\nA secret.\n<!-- /crap:redact -->' } }], /a "crap:redact" block in a public store publishes the text it marks/, 1, PUBLIC],
];

for (const [code, records, message, count = 1, config] of CASES) {
  test(`${code}: ${message.source}`, () => {
    const store = makeStore({ records, config });
    try {
      const problems = checkRecords(store.crapDir).problems;
      const matching = problems.filter((p) => message.test(p.message));
      assert.equal(matching.length, 1, `exactly one problem matches ${message}`);
      // A rule reports each problem once: the code appears only as often as the case has distinct problems.
      assert.equal(problems.filter((p) => p.code === code).length, count, `${code} reported ${count} time(s)`);
      for (const p of matching) {
        assert.equal(p.code, code, p.message);
        assert.equal(p.severity, 'error');
      }
    } finally { store.cleanup(); }
  });
}

test('every error code that checking records can produce has a case above', () => {
  // Codes produced elsewhere: links (checkLinks), unreadable files (tests/cli-consistency.test.mjs), warnings (tests/store.test.mjs, tests/declassification.test.mjs, tests/evidence.test.mjs)
  // and the history codes of "check --since", which compare two revisions of a store (tests/history.test.mjs).
  const elsewhere = new Set(['link.missing', 'link.anchor', 'link.malformed', 'file.unreadable', ...Object.keys(CODES).filter((c) => c.startsWith('history.'))]);
  const expected = Object.entries(CODES).filter(([c, s]) => s === 'error' && !elsewhere.has(c)).map(([c]) => c).sort();
  assert.deepEqual([...new Set(CASES.map(([c]) => c))].sort(), expected);
});

test('store.temporary: a temporary file left in a type folder by "crap new" is a warning', () => {
  const store = makeStore({ records: [{ id: 'EV-0101' }] });
  try {
    fs.writeFileSync(path.join(store.crapDir, 'evidence', '.EV-R0123456789abcdef01234567.tmp-00ff'), '');
    const problems = checkRecords(store.crapDir).problems;
    assert.deepEqual(problems.map((p) => [p.code, p.severity, path.basename(p.file)]), [['store.temporary', 'warning', '.EV-R0123456789abcdef01234567.tmp-00ff']]);
    assert.equal(CODES['store.temporary'], 'warning');
  } finally { store.cleanup(); }
});
