// check, list and inspect read a store the same way, report problems with codes and severities, and never crash.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { packageRoot, CODES } from '../lib/records.mjs';
import { checkLinks } from '../lib/links.mjs';
import { makeStore, runCrap } from './helpers.mjs';

const noStackTrace = (r) => assert.doesNotMatch(r.stdout + r.stderr, /\n\s+at .+:\d+:\d+/, 'no stack trace');

// One unparseable evidence record beside valid ones.
const partlyReadable = () => makeStore({
  records: [
    { id: 'CRAP-0101', title: 'Use a cache' },
    { id: 'EV-0101', title: 'Cache benchmark', refs: ['CRAP-0101'] },
    { id: 'EV-0102', title: 'Broken record', raw: 'id: EV-0102\nno front matter block\n' },
  ],
});

test('check reports an unreadable record as parse.frontmatter and exits 1', () => {
  const store = partlyReadable();
  try {
    const r = runCrap(['check'], { cwd: store.root });
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /EV-0102-broken-record\.md .*a record must start with .*\[parse\.frontmatter\]/);
    assert.match(r.stdout, /crap check: 1 error, 0 warnings in 2 records/);
  } finally { store.cleanup(); }
});

test('list prints the readable records, reports the unreadable file on stderr and exits 1', () => {
  const store = partlyReadable();
  try {
    const r = runCrap(['list'], { cwd: store.root });
    assert.equal(r.status, 1, r.stderr);
    assert.deepEqual(r.stdout.trim().split('\n').map((l) => l.split(/\s+/)[0]), ['CRAP-0101', 'EV-0101']);
    assert.match(r.stderr, /EV-0102-broken-record\.md .*\[parse\.frontmatter\]/);
    noStackTrace(r);
  } finally { store.cleanup(); }
});

test('inspect prints a readable record, reports the unreadable file on stderr and exits 1', () => {
  const store = partlyReadable();
  try {
    const r = runCrap(['inspect', 'CRAP-0101'], { cwd: store.root });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stdout, /^id: CRAP-0101$/m);
    assert.match(r.stdout, /^referenced by: EV-0101$/m);
    assert.match(r.stderr, /EV-0102-broken-record\.md .*\[parse\.frontmatter\]/);
  } finally { store.cleanup(); }
});

test('an invalid config.json stops every command with config.invalid and exit 2, without a stack trace', () => {
  for (const config of ['{"classifications": [', '{"publishable": "public"}', '{"classifications": []}', '[]']) {
    const store = makeStore({ records: [{ type: 'evidence' }] });
    try {
      fs.writeFileSync(path.join(store.crapDir, 'config.json'), config);
      for (const command of [['check'], ['list'], ['inspect', 'EV-0001']]) {
        const human = runCrap(command, { cwd: store.root });
        assert.equal(human.status, 2, `${config} ${command}: ${human.stderr}`);
        assert.match(human.stderr, /^crap: crap[\\/]config\.json: /);
        noStackTrace(human);
        const json = runCrap([...command, '--json'], { cwd: store.root });
        assert.equal(json.status, 2);
        const { error } = JSON.parse(json.stdout);
        assert.equal(error.code, 'config.invalid');
        assert.equal(error.file, 'crap/config.json');
        noStackTrace(json);
      }
    } finally { store.cleanup(); }
  }
});

test('a config.json with a byte order mark is read', () => {
  const store = makeStore({ records: [{ type: 'evidence' }] });
  try {
    fs.writeFileSync(path.join(store.crapDir, 'config.json'), '\uFEFF{"classifications": ["public"], "publishable": ["public"]}');
    const r = runCrap(['check'], { cwd: store.root });
    assert.equal(r.status, 0, r.stdout + r.stderr);
  } finally { store.cleanup(); }
});

test('a wrongly typed field is listed, not a crash', () => {
  const store = makeStore({ records: [{ id: 'CRAP-0101', status: ['proposed'] }] });
  try {
    const r = runCrap(['list'], { cwd: store.root });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^CRAP-0101\s+\[proposed\]/);
  } finally { store.cleanup(); }
});

test('a link target that cannot be decoded is a link.malformed problem, not a crash', () => {
  const store = makeStore({ records: [{ id: 'EV-0101', sections: { Claim: 'See [the file](100%.md).' } }] });
  try {
    const r = runCrap(['check'], { cwd: store.root });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stdout, /:\d+ {2}link target cannot be decoded: 100%\.md \[link\.malformed\]/);
    noStackTrace(r);
    assert.deepEqual(checkLinks(store.crapDir).map((p) => p.code), ['link.malformed']);
  } finally { store.cleanup(); }
});

test('--json problems carry a code and a severity, use / in paths and count errors and warnings', () => {
  const store = makeStore({
    records: [{ id: 'CRAP-0101', status: 'accepted' }, { id: 'EV-0101', refs: ['PISS-0404'] }],
    files: { 'crap/decisions/2026/CRAP-0102-x.md': 'stray\n' },
  });
  try {
    const r = runCrap(['check', '--json'], { cwd: store.root });
    assert.equal(r.status, 1);
    const out = JSON.parse(r.stdout);
    assert.equal(out.records, 2);
    for (const p of out.problems) {
      assert.ok(p.code in CODES, p.code);
      assert.ok(['error', 'warning'].includes(p.severity));
      assert.doesNotMatch(p.file, /\\/);
    }
    const codes = out.problems.map((p) => `${p.severity} ${p.code} ${p.file}`);
    assert.deepEqual(codes, [
      'warning store.unrecognised crap/decisions/2026/CRAP-0102-x.md',
      'error authority.missing crap/decisions/CRAP-0101-a-decision-record.md',
      'error ref.missing crap/evidence/EV-0101-a-evidence-record.md',
    ]);
    assert.equal(out.errors, 2);
    assert.equal(out.warnings, 1);
  } finally { store.cleanup(); }
});

test('an unexpected failure is one line on stderr and exit 2', () => {
  const store = makeStore();
  try {
    // A file where the decisions folder should be makes "new" fail inside the file system.
    fs.rmSync(path.join(store.crapDir, 'decisions'), { recursive: true });
    fs.writeFileSync(path.join(store.crapDir, 'decisions'), '');
    const r = runCrap(['new', 'crap', 'A decision'], { cwd: store.root });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /^crap: .+\n$/);
    noStackTrace(r);
    const json = runCrap(['new', 'crap', 'A decision', '--json'], { cwd: store.root });
    assert.equal(json.status, 2);
    assert.equal(JSON.parse(json.stdout).error.code, 'internal');
  } finally { store.cleanup(); }
});

test('docs/cli.md lists every problem code with its severity', () => {
  const doc = fs.readFileSync(path.join(packageRoot, 'docs/cli.md'), 'utf8');
  for (const [code, severity] of Object.entries(CODES)) assert.match(doc, new RegExp(`^\\| \`${code.replace('.', '\\.')}\` \\| ${severity} \\|`, 'm'), code);
});

test('list and inspect stop with store.missing when there is no crap/ folder', () => {
  const store = makeStore();
  try {
    fs.rmSync(store.crapDir, { recursive: true });
    for (const command of [['list'], ['inspect', 'CRAP-0001']]) {
      const r = runCrap(command, { cwd: store.root });
      assert.equal(r.status, 2, command.join(' '));
      assert.equal(r.stdout, '');
      assert.match(r.stderr, /^crap: no crap\/ folder in /);
      assert.equal(JSON.parse(runCrap([...command, '--json'], { cwd: store.root }).stdout).error.code, 'store.missing');
    }
  } finally { store.cleanup(); }
});

test('a record that cannot be read is reported once, and every other problem is still reported', (t) => {
  const store = makeStore({ records: [{ id: 'EV-0101', refs: ['PISS-0404'] }] });
  try {
    const broken = path.join(store.crapDir, 'evidence', 'EV-0102-broken.md');
    try {
      fs.symlinkSync(path.join(store.crapDir, 'evidence', 'nowhere.md'), broken, 'file');
    } catch (e) {
      t.skip(`symbolic links cannot be created here (${e.code})`);
      return;
    }
    for (const args of [['check', '--json'], ['check', '--links', '--json']]) {
      const r = runCrap(args, { cwd: store.root });
      assert.equal(r.status, 1, r.stdout + r.stderr);
      const codes = JSON.parse(r.stdout).problems.map((p) => `${p.code} ${path.basename(p.file)}`);
      assert.deepEqual(codes, ['file.unreadable EV-0102-broken.md', 'ref.missing EV-0101-a-evidence-record.md']);
    }
    const listed = runCrap(['list'], { cwd: store.root });
    assert.equal(listed.status, 1);
    assert.match(listed.stdout, /^EV-0101 /);
    assert.match(listed.stderr, /EV-0102-broken\.md {2}cannot read the file: ENOENT \[file\.unreadable\]/);
  } finally { store.cleanup(); }
});
