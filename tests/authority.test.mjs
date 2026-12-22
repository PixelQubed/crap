// Authority: which SIGH kinds can accept or reject a decision, which records may name an authority at all, how an
// approval binds to the text it approved, and how authority that was superseded or revoked is judged over time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { checkRecords, FROM_FORMAT } from '../lib/records.mjs';
import { makeStore, decidesEntry } from './helpers.mjs';

const KINDS = ['objective', 'constraint', 'decision', 'delegation', 'override', 'review', 'acceptance', 'rejection'];
// A store of format 1, where the binding and review rules are errors.
const F1 = { format: 1 };

/** The [code, id] of every problem in a store built from `records`. */
function problems(records, config) {
  const store = makeStore({ records, config });
  try {
    return checkRecords(store.crapDir).problems.map((p) => [p.code, p.id]);
  } finally { store.cleanup(); }
}

/** The [code, id, severity] of every problem, after `edit` has changed the text of the record `id`, when given. */
function checked(records, { config = F1, id, edit } = {}) {
  const store = makeStore({ records, config });
  try {
    if (edit) fs.writeFileSync(store.paths[id], edit(fs.readFileSync(store.paths[id], 'utf8')));
    return checkRecords(store.crapDir).problems.map((p) => [p.code, p.id, p.severity]);
  } finally { store.cleanup(); }
}

/** What a SIGH record of `kind` lists in "decides:" to name `id` correctly. */
const naming = (kind, id) => (['acceptance', 'rejection', 'review'].includes(kind) ? [decidesEntry(id)] : ['decision', 'override', 'delegation'].includes(kind) ? [id] : undefined);

test('an accepted or rejected decision fails only on a kind that cannot decide or that has the opposite outcome', () => {
  for (const status of ['accepted', 'rejected']) for (const kind of KINDS) {
    const got = problems([{ id: 'CRAP-0101', status, authority: 'SIGH-0101' }, { id: 'SIGH-0101', kind, decides: naming(kind, 'CRAP-0101') }]);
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
  // Each type has only its own fields, so the schema reports it, once.
  for (const id of ['PISS-0101', 'SNITCH-0101', 'SIGH-0102', 'EV-0101']) for (const authority of ['SIGH-0101', 'none']) {
    assert.deepEqual(problems([{ id, authority }, { id: 'SIGH-0101', kind: 'acceptance' }]), [['schema.invalid', id]], `${id} with authority ${authority}`);
  }
});

test('valid delegations still pass', () => {
  const delegation = { id: 'SIGH-0101', kind: 'delegation' };
  // An agent accepts a decision inside a delegated scope. A delegation need not name the decisions made under it.
  assert.deepEqual(problems([{ id: 'CRAP-0101', status: 'accepted', authority: 'SIGH-0101' }, delegation]), []);
  // A delegation can also reject, and a proposed decision can cite one as context.
  assert.deepEqual(problems([{ id: 'CRAP-0101', status: 'rejected', authority: 'SIGH-0101' }, delegation]), []);
  assert.deepEqual(problems([{ id: 'CRAP-0101', authority: 'SIGH-0101' }, delegation]), []);
});

// Binding an approval to the decision, and to the text, it approved.

const RETENTION = 'Keep audit logs for 7 days, then delete them.\nApply the same period in every environment.';
const decision = { id: 'CRAP-0101', status: 'accepted', authority: 'SIGH-0101', sections: { Decision: RETENTION } };
const acceptance = { id: 'SIGH-0101', kind: 'acceptance', decides: [decidesEntry('CRAP-0101', RETENTION)] };
const onDecision = (edit) => checked([decision, acceptance], { id: 'CRAP-0101', edit });

test('an acceptance whose digest matches the Decision section passes', () => {
  assert.deepEqual(checked([decision, acceptance]), []);
});

test('an edit inside the Decision section fails with binding.digest, which names both digests', () => {
  assert.deepEqual(onDecision((t) => t.replace('7 days', '365 days')), [['binding.digest', 'CRAP-0101', 'error']]);
  const store = makeStore({ records: [decision, acceptance], config: F1 });
  try {
    fs.writeFileSync(store.paths['CRAP-0101'], fs.readFileSync(store.paths['CRAP-0101'], 'utf8').replace('7 days', '365 days'));
    const [p] = checkRecords(store.crapDir).problems;
    assert.match(p.message, new RegExp(`^SIGH-0101 accepted this decision's Decision section with digest ${decidesEntry('CRAP-0101', RETENTION).split('@')[1]}, but the section now has ${decidesEntry('CRAP-0101', RETENTION.replace('7 days', '365 days')).split('@')[1]}; `));
    assert.equal(p.file, store.paths['CRAP-0101']);
  } finally { store.cleanup(); }
});

test('an edit in Problem, Consequences or Revisions passes, and so do line endings and white space', () => {
  for (const section of ['Problem', 'Consequences', 'Revisions']) {
    assert.deepEqual(onDecision((t) => t.replace(`## ${section}\n\nText.`, `## ${section}\n\nText, reworded.\n\nAnd a new paragraph.`)), [], section);
  }
  assert.deepEqual(onDecision((t) => t.replace(/\n/g, '\r\n')), [], 'CRLF line endings');
  assert.deepEqual(onDecision((t) => t.replace('then delete them.', 'then delete them.  \t').replace('## Decision\n\n', '## Decision\n\n\n\n')), [], 'trailing white space and blank lines');
});

test('a "## Decision" or "## Consequences" line inside a code fence does not end or start a section', () => {
  const fenced = `${RETENTION}\n\n\`\`\`\n## Consequences\nshown as code\n\`\`\``;
  const records = [{ ...decision, sections: { Decision: fenced } }, { ...acceptance, decides: [decidesEntry('CRAP-0101', fenced)] }];
  assert.deepEqual(checked(records), []);
  // The fenced text is part of the Decision section, so changing it changes what was accepted.
  assert.deepEqual(checked(records, { id: 'CRAP-0101', edit: (t) => t.replace('shown as code', 'changed') }), [['binding.digest', 'CRAP-0101', 'error']]);
});

test('a second Decision section fails, because what was decided is no longer clear', () => {
  assert.deepEqual(onDecision((t) => t.replace('## Consequences', '## Decision\n\nKeep them for 365 days.\n\n## Consequences')), [['binding.digest', 'CRAP-0101', 'error']]);
});

test('an authority that does not name the decision in "decides:" fails with binding.missing', () => {
  for (const kind of ['acceptance', 'decision', 'override']) {
    assert.deepEqual(checked([decision, { id: 'SIGH-0101', kind }]), [['binding.missing', 'CRAP-0101', 'error']], kind);
    // Naming another decision does not count.
    assert.deepEqual(checked([decision, { id: 'CRAP-0102' }, { id: 'SIGH-0101', kind, decides: naming(kind, 'CRAP-0102') }]), [['binding.missing', 'CRAP-0101', 'error']], kind);
  }
});

test('"decides:" in the wrong form for its kind fails with binding.form', () => {
  const form = (sigh, extra = []) => checked([decision, ...extra, { id: 'SIGH-0101', ...sigh }]).filter(([code]) => code === 'binding.form');
  const once = [['binding.form', 'SIGH-0101', 'error']];
  assert.deepEqual(form({ kind: 'acceptance', decides: ['CRAP-0101'] }), once, 'an acceptance without a digest');
  assert.deepEqual(form({ kind: 'rejection', decides: ['CRAP-0102'] }, [{ id: 'CRAP-0102', status: 'rejected', authority: 'SIGH-0101' }]), once, 'a rejection without a digest');
  for (const kind of ['decision', 'override', 'delegation']) assert.deepEqual(form({ kind, decides: [decidesEntry('CRAP-0101', RETENTION)] }), once, `${kind} with a digest`);
  for (const kind of ['objective', 'constraint']) assert.deepEqual(form({ kind, decides: ['CRAP-0101'] }), once, `${kind} with "decides:"`);
  assert.deepEqual(form({ kind: 'decision', decides: ['CRAP-0101', 'CRAP-0101'] }), once, 'the same decision twice');
  // On a record that is not a SIGH record, the schema reports the field, in any format.
  assert.deepEqual(checked([{ id: 'PISS-0101', decides: ['CRAP-0101'] }, { id: 'CRAP-0101' }]), [['schema.invalid', 'PISS-0101', 'error']]);
});

test('a "decides:" entry naming a proposal fails with binding.target, and a missing one with ref.missing', () => {
  assert.deepEqual(checked([{ id: 'PISS-0101' }, { id: 'SIGH-0101', kind: 'decision', decides: ['PISS-0101'] }]), [['binding.target', 'SIGH-0101', 'error']]);
  assert.deepEqual(checked([{ id: 'SIGH-0101', kind: 'decision', decides: ['CRAP-0404'] }]), [['ref.missing', 'SIGH-0101', 'error']]);
  // A malformed entry breaks the schema.
  assert.deepEqual(checked([{ id: 'CRAP-0101' }, { id: 'SIGH-0101', kind: 'acceptance', decides: ['CRAP-0101@sha1:00'] }]).map(([code]) => code), ['schema.invalid']);
});

test('each new rule is an error at format 1 and a warning at format 0', () => {
  const cases = {
    'binding.missing': [decision, { id: 'SIGH-0101', kind: 'acceptance' }],
    'binding.digest': [{ ...decision, sections: { Decision: 'Changed.' } }, acceptance],
    'binding.form': [decision, { id: 'SIGH-0101', kind: 'acceptance', decides: ['CRAP-0101'] }],
    'binding.target': [{ id: 'PISS-0101' }, { id: 'SIGH-0101', kind: 'decision', decides: ['PISS-0101'] }],
    'authority.superseded': [decision, { ...acceptance, status: 'superseded', superseded_by: 'SIGH-0102' }, { id: 'SIGH-0102', kind: 'decision', supersedes: ['SIGH-0101'] }],
    'frontmatter.legacy': [{ id: 'EV-0101', title: "'Single quotes'" }],
  };
  assert.deepEqual(Object.keys(cases).sort(), Object.keys(FROM_FORMAT).sort());
  for (const [code, records] of Object.entries(cases)) for (const [config, severity] of [[F1, 'error'], [{ format: 0 }, 'warning'], [null, 'warning']]) {
    const got = checked(records, { config }).filter(([c]) => c === code);
    assert.deepEqual(got.map(([, , s]) => s), [severity], `${code} in a store of format ${config ? config.format : '0, without config.json'}`);
  }
});

// A review can accept or reject a decision, and then binds the text as an acceptance or rejection does.

test('a review that accepts or rejects a decision passes with a matching digest, and fails without one', () => {
  for (const status of ['accepted', 'rejected']) {
    const d = { ...decision, status };
    const review = { id: 'SIGH-0101', kind: 'review' };
    assert.deepEqual(checked([d, { ...review, decides: [decidesEntry('CRAP-0101', RETENTION)] }]), [], `${status}, with a digest`);
    assert.deepEqual(checked([d, { ...review, decides: ['CRAP-0101'] }]), [['binding.form', 'CRAP-0101', 'error']], `${status}, without a digest`);
    assert.deepEqual(checked([d, review]), [['binding.missing', 'CRAP-0101', 'error']], `${status}, without "decides:"`);
    assert.deepEqual(checked([{ ...d, sections: { Decision: 'Changed.' } }, { ...review, decides: [decidesEntry('CRAP-0101', RETENTION)] }]), [['binding.digest', 'CRAP-0101', 'error']], `${status}, text changed`);
  }
});

test('a review of a proposed decision, or of none, may name decisions without a digest, or name none', () => {
  const review = { id: 'SIGH-0101', kind: 'review' };
  assert.deepEqual(checked([{ id: 'CRAP-0101', authority: 'SIGH-0101' }, review]), []);
  assert.deepEqual(checked([{ id: 'CRAP-0101', authority: 'SIGH-0101' }, { ...review, decides: ['CRAP-0101'] }]), []);
  assert.deepEqual(checked([{ id: 'CRAP-0101' }, { ...review, decides: ['CRAP-0101'] }]), []);
  assert.deepEqual(checked([{ id: 'CRAP-0101', sections: { Decision: 'Changed.' } }, { ...review, decides: [decidesEntry('CRAP-0101', RETENTION)] }]), [['binding.digest', 'CRAP-0101', 'error']], 'a digest it does give is checked');
});

// Authority over time. Records are dated 2026-12-20 unless given another date.

test('authority superseded after it was given leaves the decision standing, with a warning', () => {
  const records = [decision, { ...acceptance, status: 'superseded', superseded_by: 'SIGH-0102' }, { id: 'SIGH-0102', kind: 'decision', supersedes: ['SIGH-0101'], date: '2026-12-22' }];
  assert.deepEqual(checked(records), [['authority.ended', 'CRAP-0101', 'warning']]);
});

test('authority revoked after it was given leaves the decision standing, with a warning', () => {
  const records = [decision, { ...acceptance, status: 'revoked', revoked_by: 'SIGH-0102' }, { id: 'SIGH-0102', kind: 'decision', date: '2026-12-22' }];
  assert.deepEqual(checked(records), [['authority.ended', 'CRAP-0101', 'warning']]);
});

test('authority revoked as void from the start fails every decision that relied on it', () => {
  const records = [decision, { ...acceptance, status: 'revoked', revoked_by: 'SIGH-0102', revocation: 'void' }, { id: 'SIGH-0102', kind: 'decision', date: '2026-12-22' }];
  assert.deepEqual(checked(records), [['authority.revoked', 'CRAP-0101', 'error']]);
});

test('when a date is missing, or the order cannot be shown, the stricter result applies', () => {
  const superseding = { id: 'SIGH-0102', kind: 'decision', supersedes: ['SIGH-0101'] };
  const superseded = { ...acceptance, status: 'superseded', superseded_by: 'SIGH-0102' };
  // Revoked, with no record that dates the revocation: void, as before this rule.
  assert.deepEqual(checked([decision, { ...acceptance, status: 'revoked' }]), [['authority.revoked', 'CRAP-0101', 'error']]);
  // Revoked by a record without a date.
  assert.deepEqual(checked([decision, { ...acceptance, status: 'revoked', revoked_by: 'SIGH-0102' }, { id: 'SIGH-0102', kind: 'decision', date: undefined }]),
    [['schema.invalid', 'SIGH-0102', 'error'], ['authority.revoked', 'CRAP-0101', 'error']]);
  // Superseded on the day the authority was given: the dates cannot show that the decision came first.
  assert.deepEqual(checked([decision, superseded, superseding]), [['authority.superseded', 'CRAP-0101', 'error']]);
  // Superseded by a record without a date.
  assert.deepEqual(checked([decision, superseded, { ...superseding, date: undefined }]), [['schema.invalid', 'SIGH-0102', 'error'], ['authority.superseded', 'CRAP-0101', 'error']]);
  // Revoked on or before the day it was given.
  assert.deepEqual(checked([decision, { ...acceptance, status: 'revoked', revoked_by: 'SIGH-0102' }, { id: 'SIGH-0102', kind: 'decision', date: '2026-12-19' }]), [['authority.revoked', 'CRAP-0101', 'error']]);
});

test('a decision made under a delegation after the delegation was superseded fails; one made before stands', () => {
  const delegation = { id: 'SIGH-0101', kind: 'delegation', status: 'superseded', superseded_by: 'SIGH-0102' };
  const successor = { id: 'SIGH-0102', kind: 'delegation', supersedes: ['SIGH-0101'], date: '2026-12-22' };
  assert.deepEqual(checked([{ ...decision, date: '2026-12-23' }, delegation, successor]), [['authority.superseded', 'CRAP-0101', 'error']]);
  assert.deepEqual(checked([{ ...decision, date: '2026-12-21' }, delegation, successor]), [['authority.ended', 'CRAP-0101', 'warning']]);
});

test('a re-acceptance of changed text is a new SIGH record that supersedes the first, and "authority:" stays', () => {
  const changed = RETENTION.replace('7 days', '30 days');
  const records = [
    { ...decision, sections: { Decision: changed, Revisions: '2026-12-22: the period changed to 30 days, accepted in SIGH-0102.' } },
    { ...acceptance, status: 'superseded', superseded_by: 'SIGH-0102' },
    { id: 'SIGH-0102', kind: 'acceptance', supersedes: ['SIGH-0101'], date: '2026-12-22', decides: [decidesEntry('CRAP-0101', changed)] },
  ];
  assert.deepEqual(checked(records), []);
  // Without the re-acceptance, the change is caught.
  assert.deepEqual(checked([{ ...decision, sections: { Decision: changed } }, acceptance]), [['binding.digest', 'CRAP-0101', 'error']]);
});

test('a decision whose authority was void is decided again by a new SIGH record that names it; "authority:" stays', () => {
  const records = [
    { ...decision, sections: { Decision: RETENTION, Revisions: '2026-12-22: SIGH-0101 was revoked as void; the owner decided again in SIGH-0103.' } },
    { ...acceptance, status: 'revoked', revoked_by: 'SIGH-0102', revocation: 'void' },
    { id: 'SIGH-0102', kind: 'decision', date: '2026-12-22' },
    { id: 'SIGH-0103', kind: 'acceptance', date: '2026-12-22', decides: [decidesEntry('CRAP-0101', RETENTION)] },
  ];
  assert.deepEqual(checked(records), []);
  // A review that names it without a digest is context, and does not decide it again.
  assert.deepEqual(checked([...records.slice(0, 3), { id: 'SIGH-0103', kind: 'review', decides: ['CRAP-0101'] }]), [['authority.revoked', 'CRAP-0101', 'error']]);
  // Nor does a rejection, for an accepted decision.
  assert.deepEqual(checked([...records.slice(0, 3), { ...records[3], kind: 'rejection' }]), [['authority.revoked', 'CRAP-0101', 'error']]);
});

test('"revoked_by:" and "revocation:" need status revoked, and "revoked_by:" names a SIGH record', () => {
  assert.deepEqual(checked([{ id: 'SIGH-0101', revoked_by: 'SIGH-0102' }, { id: 'SIGH-0102' }]), [['lineage.status', 'SIGH-0101', 'error']]);
  assert.deepEqual(checked([{ id: 'SIGH-0101', revocation: 'void' }]), [['lineage.status', 'SIGH-0101', 'error']]);
  assert.deepEqual(checked([{ id: 'SIGH-0101', status: 'revoked', revoked_by: 'EV-0101' }, { id: 'EV-0101' }]).map(([code]) => code), ['schema.invalid', 'ref.type']);
});

// An authority that ended keeps binding the text it decided, covers only what came before its end, and is replaced only
// by a SIGH record that decides the decision again after the end.

test('an acceptance that was superseded or revoked later still binds the text it accepted', () => {
  const later = { id: 'SIGH-0102', kind: 'decision', date: '2026-12-22' };
  const changed = (t) => t.replace('7 days', '365 days');
  const superseded = [decision, { ...acceptance, status: 'superseded', superseded_by: 'SIGH-0102' }, { ...later, supersedes: ['SIGH-0101'] }];
  const revoked = [decision, { ...acceptance, status: 'revoked', revoked_by: 'SIGH-0102' }, later];
  for (const [name, records] of [['superseded', superseded], ['revoked', revoked]]) {
    assert.deepEqual(checked(records), [['authority.ended', 'CRAP-0101', 'warning']], `${name}, text unchanged`);
    assert.deepEqual(checked(records, { id: 'CRAP-0101', edit: changed }), [['binding.digest', 'CRAP-0101', 'error'], ['authority.ended', 'CRAP-0101', 'warning']], `${name}, text changed`);
  }
});

test('a decision dated on or after its authority ended fails, whatever the kind', () => {
  const owner = { id: 'SIGH-0101', kind: 'decision', decides: ['CRAP-0101'] };
  const withdrawal = { id: 'SIGH-0102', kind: 'decision', date: '2026-12-22' };
  const revoked = [{ ...owner, status: 'revoked', revoked_by: 'SIGH-0102' }, withdrawal];
  const superseded = [{ ...owner, status: 'superseded', superseded_by: 'SIGH-0102' }, { ...withdrawal, supersedes: ['SIGH-0101'] }];
  for (const [date, revokedCode, supersededCode, severity] of [['2026-12-25', 'authority.revoked', 'authority.superseded', 'error'], ['2026-12-22', 'authority.revoked', 'authority.superseded', 'error'], ['2026-12-21', 'authority.ended', 'authority.ended', 'warning']]) {
    assert.deepEqual(checked([{ ...decision, date }, ...revoked]), [[revokedCode, 'CRAP-0101', severity]], `revoked on 22 December, decision of ${date}`);
    assert.deepEqual(checked([{ ...decision, date }, ...superseded]), [[supersededCode, 'CRAP-0101', severity]], `superseded on 22 December, decision of ${date}`);
  }
});

test('only a SIGH record dated on or after the end, of a kind that decides, with a matching digest, decides again', () => {
  const voided = [decision, { ...acceptance, status: 'revoked', revoked_by: 'SIGH-0102', revocation: 'void' }, { id: 'SIGH-0102', kind: 'decision', date: '2026-12-22' }];
  const again = { id: 'SIGH-0103', kind: 'acceptance', date: '2026-12-22', decides: [decidesEntry('CRAP-0101', RETENTION)] };
  assert.deepEqual(checked([...voided, again]), [], 'an acceptance on the day of the revocation');
  assert.deepEqual(checked([...voided, { ...again, kind: 'decision', decides: ['CRAP-0101'] }]), [], 'a decision naming it');
  assert.deepEqual(checked([...voided, { ...again, kind: 'override', decides: ['CRAP-0101'] }]), [], 'an override naming it');
  assert.deepEqual(checked([...voided, { ...again, date: '2026-12-21' }]), [['authority.revoked', 'CRAP-0101', 'error']], 'dated before the revocation');
  assert.deepEqual(checked([...voided, { ...again, kind: 'delegation', decides: ['CRAP-0101'] }]), [['authority.revoked', 'CRAP-0101', 'error']], 'a delegation');
  assert.deepEqual(checked([...voided, { ...again, decides: [decidesEntry('CRAP-0101', 'Other text.')] }]),
    [['authority.revoked', 'CRAP-0101', 'error'], ['binding.digest', 'CRAP-0101', 'error']], 'a digest of other text');
  // A void authority of the wrong kind or polarity is still reported when another record decides again.
  assert.deepEqual(checked([...voided.map((r) => (r.id === 'SIGH-0101' ? { ...r, kind: 'rejection' } : r)), again]), [['authority.polarity', 'CRAP-0101', 'error']], 'a rejection');
  assert.deepEqual(checked([...voided.map((r) => (r.id === 'SIGH-0101' ? { ...r, kind: 'objective', decides: undefined } : r)), again]), [['authority.kind', 'CRAP-0101', 'error']], 'an objective');
});
