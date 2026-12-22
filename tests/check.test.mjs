import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, spawnSync } from 'node:child_process';
import { promisify } from 'node:util';
import { checkRecords, packageRoot } from '../lib/records.mjs';
import { parseRecord, FrontMatterError } from '../lib/frontmatter.mjs';
import { checkLinks } from '../lib/links.mjs';
import { assertSupported } from '../lib/schema.mjs';
import { decidesEntry } from './helpers.mjs';

const SECTIONS = {
  decisions: ['Problem', 'Human contribution', 'Agent contribution', 'Alternatives', 'Challenges', 'Evidence', 'Decision', 'Consequences', 'Revisions'],
  piss: ['Proposal', 'Rationale', 'Assumptions', 'Validation', 'Outcome'],
  snitch: ['Original position', 'Challenge', 'Evidence', 'Resolution', 'What was learned'],
  sigh: ['Statement', 'Scope'],
  evidence: ['Claim', 'Source', 'Reproduction'],
};

/** Build a throwaway project: records is { 'decisions/CRAP-0001-x.md': {front matter} }. */
function project(records, config) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'crap-test-'));
  for (const [rel, data] of Object.entries(records)) {
    const file = path.join(root, 'crap', rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const fm = Object.entries(data).map(([k, v]) => `${k}: ${Array.isArray(v) ? `[${v.join(', ')}]` : v}`).join('\n');
    const body = SECTIONS[rel.split('/')[0]].map((s) => `## ${s}\n\nText.\n`).join('\n');
    fs.writeFileSync(file, `---\n${fm}\n---\n\n# ${data.id}\n\n${body}`);
  }
  if (config) fs.writeFileSync(path.join(root, 'crap', 'config.json'), JSON.stringify(config));
  return path.join(root, 'crap');
}
const problems = (crapDir) => checkRecords(crapDir).problems.map((p) => p.message);

const sigh = (id, extra = {}) => ({ id, type: 'authority', title: 'Owner objective', status: 'active', date: '2026-12-20', classification: 'public', kind: 'acceptance', by: 'owner', ...extra });
const decision = (id, extra = {}) => ({ id, type: 'decision', title: 'A decision', status: 'proposed', date: '2026-12-20', classification: 'public', proposed_by: ['agent'], authority: 'none', ...extra });
const ev = (id, extra = {}) => ({ id, type: 'evidence', title: 'Some evidence', status: 'current', date: '2026-12-20', classification: 'public', origin: 'observed', verification: 'verified', ...extra });

test("CRAP's own records and the example project pass", () => {
  assert.deepEqual(problems(path.join(packageRoot, 'crap')), []);
  assert.deepEqual(problems(path.join(packageRoot, 'examples/hypothetical-project/crap')), []);
});

test('every Markdown link in the repository resolves', () => {
  assert.deepEqual(checkLinks(packageRoot).map((p) => `${path.relative(packageRoot, p.file)}:${p.line} ${p.message}`), []);
});

test('an accepted decision without a human authority record fails', () => {
  assert.match(problems(project({ 'decisions/CRAP-0001-a.md': decision('CRAP-0001', { status: 'accepted' }) })).join('\n'), /needs "authority:"/);
});

test('an accepted decision citing an active SIGH record passes, a revoked one fails', () => {
  assert.deepEqual(problems(project({ 'decisions/CRAP-0001-a.md': decision('CRAP-0001', { status: 'accepted', authority: 'SIGH-0001' }), 'sigh/SIGH-0001-a.md': sigh('SIGH-0001', { decides: [decidesEntry('CRAP-0001')] }) })), []);
  assert.match(problems(project({ 'decisions/CRAP-0001-a.md': decision('CRAP-0001', { status: 'accepted', authority: 'SIGH-0001' }), 'sigh/SIGH-0001-a.md': sigh('SIGH-0001', { status: 'revoked' }) })).join('\n'), /was revoked/);
});

test('an objective or constraint is context, not approval', () => {
  for (const kind of ['objective', 'constraint']) {
    const p = problems(project({ 'decisions/CRAP-0001-a.md': decision('CRAP-0001', { status: 'accepted', authority: 'SIGH-0001' }), 'sigh/SIGH-0001-a.md': sigh('SIGH-0001', { kind }) }));
    assert.match(p.join('\n'), new RegExp(`is a ${kind}; only`));
  }
  assert.deepEqual(problems(project({ 'decisions/CRAP-0001-a.md': decision('CRAP-0001', { status: 'accepted', authority: 'SIGH-0001' }), 'sigh/SIGH-0001-a.md': sigh('SIGH-0001', { kind: 'delegation' }) })), []);
});

test('an inference cannot be marked verified without evidence', () => {
  const piss = (extra) => ({ id: 'PISS-0001', type: 'proposal', title: 'A hypothesis', status: 'open', date: '2026-12-20', classification: 'public', origin: 'inferred', verification: 'verified', ...extra });
  assert.match(problems(project({ 'piss/PISS-0001-a.md': piss({}) })).join('\n'), /cannot be verified without "evidence:"/);
  assert.deepEqual(problems(project({ 'piss/PISS-0001-a.md': piss({ evidence: ['EV-0001'] }), 'evidence/EV-0001-a.md': ev('EV-0001') })), []);
});

test('derived content inherits the most restrictive classification unless a human declassifies it', () => {
  const src = ev('EV-0001', { classification: 'restricted' });
  assert.match(problems(project({ 'decisions/CRAP-0001-a.md': decision('CRAP-0001', { derived_from: ['EV-0001'] }), 'evidence/EV-0001-a.md': src })).join('\n'), /raise it or cite "declassified_by:"/);
  assert.deepEqual(problems(project({ 'decisions/CRAP-0001-a.md': decision('CRAP-0001', { derived_from: ['EV-0001'], declassified_by: 'SIGH-0001' }), 'evidence/EV-0001-a.md': src, 'sigh/SIGH-0001-a.md': sigh('SIGH-0001') })), []);
  // A reference is not derivation: a public decision may cite restricted evidence by id.
  assert.deepEqual(problems(project({ 'decisions/CRAP-0001-a.md': decision('CRAP-0001', { evidence: ['EV-0001'] }), 'evidence/EV-0001-a.md': src })), []);
});

test('references, fields, folders and classifications are checked', () => {
  const p = problems(project({
    'decisions/CRAP-0001-a.md': decision('CRAP-0001', { refs: ['PISS-0009'], colour: 'brown' }),
    'piss/CRAP-0002-b.md': decision('CRAP-0002'),
    'evidence/EV-0001-c.md': ev('EV-0001', { classification: 'secret' }),
    'sigh/SIGH-0001-d.md': sigh('SIGH-0001', { recipients: ['maintainers'] }),
  })).join('\n');
  assert.match(p, /refs: PISS-0009 does not exist/);
  assert.match(p, /colour is not a recognised field/);
  assert.match(p, /CRAP-0002 belongs in decisions\//);
  assert.match(p, /classification "secret" is not in/);
  assert.match(p, /"recipients:" restricts who may receive it/);
});

test('front matter outside the subset is rejected', () => {
  assert.throws(() => parseRecord('---\nid: X\nnested:\n  key: value\n---\n'), FrontMatterError);
  assert.throws(() => parseRecord('no front matter'), FrontMatterError);
  assert.deepEqual(parseRecord('---\na: [x, "y, z"]\nb:\n  - one\n---\nbody').data, { a: ['x', 'y, z'], b: ['one'] });
});

test('broken links and missing anchors are reported', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'crap-links-'));
  fs.writeFileSync(path.join(root, 'a.md'), '# Title\n\n[ok](a.md#title) [bad](missing.md) [anchor](a.md#nope) [web](https://example.org) `[code](nowhere.md)`\n');
  const msgs = checkLinks(root).map((p) => p.message);
  assert.deepEqual(msgs, ['link target not found: missing.md', 'no heading for #nope in a.md']);
});

test('the schema interpreter refuses keywords it does not implement', () => {
  assert.throws(() => assertSupported({ type: 'object', properties: { a: { oneOf: [] } } }), /unsupported schema keyword "oneOf"/);
});

test('crap new creates all five types and preserves repeated titles', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'crap-new-'));
  const run = (...a) => spawnSync(process.execPath, [path.join(packageRoot, 'bin/crap.mjs'), ...a], { encoding: 'utf8' });
  assert.equal(run('init', root).status, 0);
  for (const kind of ['crap', 'crap', 'piss', 'snitch', 'sigh', 'evidence']) assert.equal(run('new', kind, `A ${kind} record`, root).status, 0);
  const names = fs.readdirSync(path.join(root, 'crap/decisions'));
  assert.equal(names.length, 2);
  // The default classification, project, is not publishable, so the title stays out of the file name.
  for (const name of names) assert.match(name, /^CRAP-R[0-9a-f]{24}\.md$/);
  const check = run('check', root);
  assert.equal(check.status, 0, check.stdout);
});

const cli = path.join(packageRoot, 'bin/crap.mjs');
const runAsync = promisify(execFile);
async function create(root, type, title) {
  const { stdout } = await runAsync(process.execPath, [cli, 'new', type, title, root]);
  const file = path.resolve(stdout.trim());
  const { data } = parseRecord(fs.readFileSync(file, 'utf8'));
  assert.match(data.id, /^[A-Z]+-R[0-9a-f]{24}$/);
  // Named by the id alone: the default classification, project, is not publishable.
  assert.equal(path.basename(file), `${data.id}.md`);
  return { file, id: data.id };
}

test('independent lanes merge identical titles without losing records or crossing authority links', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'crap-lanes-'));
  const merged = path.join(root, 'merged');
  const lanes = await Promise.all(['alpha', 'beta'].map(async (name) => {
    const dir = path.join(root, name);
    await runAsync(process.execPath, [cli, 'init', dir]);
    const [d, a] = await Promise.all([create(dir, 'crap', 'Cache design'), create(dir, 'sigh', 'Accept cache')]);
    // The acceptance names the decision, with the digest that "crap accept" prints for its Decision section.
    const { stdout: decides } = await runAsync(process.execPath, [cli, 'accept', d.id, dir]);
    fs.writeFileSync(a.file, fs.readFileSync(a.file, 'utf8').replace('kind: objective', 'kind: acceptance').replace(/^by: .*$/m, (by) => `${by}\n${decides.trim()}`));
    fs.writeFileSync(d.file, fs.readFileSync(d.file, 'utf8')
      .replace('status: proposed', 'status: accepted').replace('authority: none', 'authority: ' + a.id));
    assert.deepEqual(problems(path.join(dir, 'crap')), []);
    return { dir, d, a };
  }));
  for (const { dir, d, a } of lanes) for (const { file } of [d, a]) {
    const target = path.join(merged, path.relative(dir, file));
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(file, target, fs.constants.COPYFILE_EXCL);
  }
  const checked = checkRecords(path.join(merged, 'crap'));
  assert.deepEqual(checked.problems, []);
  assert.equal(new Set(checked.records.map(r => r.data.id)).size, 4);
  for (const { d, a } of lanes) {
    const { stdout } = await runAsync(process.execPath, [cli, 'inspect', a.id, merged]);
    assert.equal(stdout.trim().split('\n').at(-1), 'referenced by: ' + d.id);
  }
});

test('simultaneous writers in one checkout keep every record', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'crap-writers-'));
  await runAsync(process.execPath, [cli, 'init', root]);
  const writers = Array.from({ length: 8 }, () => create(root, 'evidence', 'Same experiment'));
  const ids = (await Promise.all(writers)).map(r => r.id);
  assert.equal(new Set(ids).size, writers.length);
  const checked = checkRecords(path.join(root, 'crap'));
  assert.deepEqual(checked.problems, []);
  assert.equal(checked.records.length, writers.length);
});

test('legacy and random ids coexist across reference fields and retain type restrictions', () => {
  const a = 'SIGH-R123456789abcdef012345678';
  const d = 'CRAP-R0123456789abcdef01234567';
  const e = 'EV-Rabcdef0123456789abcdef01';
  const files = {
    [`sigh/${a}-approval.md`]: sigh(a, { refs: ['CRAP-0001', d], decides: [decidesEntry(d)] }),
    [`evidence/${e}-test.md`]: ev(e),
    'decisions/CRAP-0001-old.md': decision('CRAP-0001', { status: 'superseded', superseded_by: d }),
    [`decisions/${d}-new.md`]: decision(d, { status: 'accepted', authority: a, supersedes: ['CRAP-0001'],
      derived_from: [e], evidence: [e], declassified_by: a, refs: ['PISS-0001'] }),
    'piss/PISS-0001-idea.md': { id: 'PISS-0001', type: 'proposal', title: 'An idea', status: 'promoted',
      date: '2026-12-20', classification: 'public', promoted_to: d, origin: 'inferred', verification: 'unverified' },
  };
  assert.deepEqual(problems(project(files)), []);
  files['decisions/CRAP-0001-old.md'].evidence = [a];
  assert.match(problems(project(files)).join('\n'), /evidence\[0\]/);
  for (const id of ['CRAP-R1234', d + 'a', d.toUpperCase(), d.replace('-R', '-r')]) {
    assert.match(problems(project({ [`decisions/${id}-invalid.md`]: decision(id) })).join('\n'), /does not match/);
  }
});

test('a duplicate authority is ambiguous for both check and inspect', () => {
  const dir = project({
    'sigh/SIGH-0001-a.md': sigh('SIGH-0001', { status: 'revoked' }),
    'sigh/SIGH-0001-b.md': sigh('SIGH-0001'),
    'decisions/CRAP-0001-x.md': decision('CRAP-0001', { status: 'accepted', authority: 'SIGH-0001' }),
  });
  const errors = problems(dir).join('\n');
  assert.match(errors, /duplicate id SIGH-0001/);
  assert.match(errors, /authority: SIGH-0001 is ambiguous/);
  const result = spawnSync(process.execPath, [cli, 'inspect', 'SIGH-0001', dir], { encoding: 'utf8' });
  assert.equal(result.status, 2);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /ambiguous id SIGH-0001.*a\.md.*b\.md/);
});
