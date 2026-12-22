// Guards that keep the repository safe and consistent to publish.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { packageRoot, loadConfig } from '../lib/records.mjs';
import { makeStore, runCrap } from './helpers.mjs';
import { scanRedaction } from '../lib/redaction.mjs';

const SKIP = new Set(['.git', 'node_modules', 'LICENSES']);
function textFiles(dir = packageRoot, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) textFiles(p, out);
    else if (/\.(md|mjs|js|json|txt|yml)$/.test(e.name) || ['LICENSE', '.gitignore', '.gitattributes'].includes(e.name)) out.push(p);
  }
  return out;
}
const rel = (p) => path.relative(packageRoot, p);
const crap = (...args) => spawnSync(process.execPath, [path.join(packageRoot, 'bin/crap.mjs'), ...args], { encoding: 'utf8' });

test('no machine paths or email addresses in published files', () => {
  const found = [];
  for (const f of textFiles()) {
    const lines = fs.readFileSync(f, 'utf8').split('\n');
    lines.forEach((l, i) => {
      if (/\b[A-Za-z]:[\\/](Users|Git|AI)\b|\/home\/[a-z]|\/Users\/[A-Za-z]/.test(l)) found.push(`${rel(f)}:${i + 1} machine path`);
      if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}/.test(l)) found.push(`${rel(f)}:${i + 1} email address`);
    });
  }
  assert.deepEqual(found, []);
});

test('licence files are present, referenced, and the Creative Commons texts are complete', () => {
  for (const f of ['LICENSE', 'LICENSE-DOCS.md', 'LICENSE-TEMPLATES.md', 'LICENSES/CC-BY-4.0.txt', 'LICENSES/CC0-1.0.txt'])
    assert.ok(fs.existsSync(path.join(packageRoot, f)), `${f} missing`);
  const by = fs.readFileSync(path.join(packageRoot, 'LICENSES/CC-BY-4.0.txt'), 'utf8');
  assert.match(by, /Creative Commons Attribution 4\.0 International Public License/);
  assert.match(by, /Section 8 -- Interpretation\./);
  const zero = fs.readFileSync(path.join(packageRoot, 'LICENSES/CC0-1.0.txt'), 'utf8');
  assert.match(zero, /CC0 1\.0 Universal/);
  assert.match(zero, /4\. Limitations and Disclaimers\./);
  const pkg = JSON.parse(fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf8'));
  assert.equal(pkg.license, 'MIT AND CC-BY-4.0 AND CC0-1.0');
  assert.match(fs.readFileSync(path.join(packageRoot, 'LICENSE'), 'utf8'), /^MIT License\n\nCopyright \(c\) 2026 PixelQubed\n/);
});

test('text files use LF line endings and have no trailing whitespace', () => {
  const found = [];
  for (const f of textFiles()) {
    const t = fs.readFileSync(f, 'utf8');
    if (t.includes('\r\n')) found.push(`${rel(f)} CRLF`);
    t.split('\n').forEach((l, i) => { if (/[ \t]+$/.test(l)) found.push(`${rel(f)}:${i + 1} trailing whitespace`); });
    if (t.length && !t.endsWith('\n')) found.push(`${rel(f)} no final newline`);
  }
  assert.deepEqual(found, []);
});

test('the command exits 0 when clean, 1 on problems and 2 when it cannot run', () => {
  assert.equal(crap('check').status, 0);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'crap-exit-'));
  assert.equal(crap('check', root).status, 2, 'missing crap/ folder');
  assert.equal(crap('frobnicate').status, 2, 'unknown command');
  assert.equal(crap('new', 'nonsense', 'x', root).status, 2, 'unknown record type');
  assert.equal(crap('new', 'crap', 'A decision', root).status, 2, 'no store: new creates none');
  assert.equal(crap('init', root).status, 0);
  const created = crap('new', 'crap', 'A decision', root);
  assert.equal(created.status, 0, created.stderr);
  const file = path.resolve(created.stdout.trim());
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('status: proposed', 'status: accepted'));
  const r = crap('check', root, '--json');
  assert.equal(r.status, 1);
  assert.equal(JSON.parse(r.stdout).problems.length, 1);
});

test('funding is configured for Ko-fi and the tool never mentions it', () => {
  const funding = fs.readFileSync(path.join(packageRoot, '.github/FUNDING.yml'), 'utf8');
  assert.equal(funding, 'ko_fi: pixelqubed\n');
  const readme = fs.readFileSync(path.join(packageRoot, 'README.md'), 'utf8');
  assert.match(readme, /\]\(https:\/\/ko-fi\.com\/pixelqubed\)/);
  const found = [];
  for (const dir of ['bin', 'lib'])
    for (const f of fs.readdirSync(path.join(packageRoot, dir)))
      if (/ko-?fi|donat|sponsor|fund|brew|coffee/i.test(fs.readFileSync(path.join(packageRoot, dir, f), 'utf8'))) found.push(`${dir}/${f}`);
  assert.deepEqual(found, []);
});

test('links to the project use the lower-case public repository, and the badge links to it', () => {
  const found = [];
  for (const f of textFiles())
    fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => {
      for (const m of l.matchAll(/github\.com\/PixelQubed\/([A-Za-z0-9_.-]+)/g))
        if (m[1].toLowerCase() === 'crap' && m[1] !== 'crap') found.push(`${rel(f)}:${i + 1} ${m[0]}`);
    });
  assert.deepEqual(found, []);
  const readme = fs.readFileSync(path.join(packageRoot, 'README.md'), 'utf8');
  assert.match(readme, /\[!\[This project gives a CRAP\]\([^)]+\)\]\(https:\/\/github\.com\/PixelQubed\/crap\)/);
});

// Public stores: crap/config.json "public": true, after which check and new allow only what may be published.
const PUBLIC = { format: 1, classifications: ['public', 'project', 'confidential'], publishable: ['public'], public: true };
const PRIVATE = { format: 1, classifications: ['public', 'project', 'confidential'], publishable: ['public'] };
const codesOf = (r) => JSON.parse(r.stdout).problems.map((p) => p.code);
/** Every file under a folder, relative to it. */
const filesUnder = (dir) => fs.readdirSync(dir, { recursive: true }).sort();

test('this repository\'s store is public, and check on it is clean', () => {
  assert.equal(loadConfig(path.join(packageRoot, 'crap')).public, true);
  const r = crap('check', packageRoot, '--all', '--strict', '--json');
  assert.equal(r.status, 0, r.stdout);
  assert.deepEqual(JSON.parse(r.stdout).problems, []);
});

test('the example project is not a public store', () => {
  assert.equal(loadConfig(path.join(packageRoot, 'examples/hypothetical-project/crap')).public, false);
});

test('a public store rejects a record whose classification is not publishable', () => {
  const store = makeStore({ config: PUBLIC, records: [{ id: 'EV-0101' }, { id: 'EV-0102', classification: 'confidential' }] });
  try {
    const r = runCrap(['check', '--json'], { cwd: store.root });
    assert.equal(r.status, 1, r.stdout);
    const [p] = JSON.parse(r.stdout).problems;
    assert.deepEqual([p.code, p.severity, p.id], ['publication.classification', 'error', 'EV-0102']);
    assert.match(p.message, /classification "confidential" is not publishable, and crap\/config\.json declares this store public; publishable: public/);
    assert.equal(JSON.parse(r.stdout).problems.length, 1);
  } finally { store.cleanup(); }
});

test('the same records pass in a store that is not public', () => {
  const store = makeStore({ config: PRIVATE, records: [{ id: 'EV-0101', classification: 'confidential', sections: { Claim: '<!-- crap:redact -->\nA secret.\n<!-- /crap:redact -->' } }] });
  try {
    const r = runCrap(['check', '--strict'], { cwd: store.root });
    assert.equal(r.status, 0, r.stdout);
  } finally { store.cleanup(); }
});

test('an unknown classification in a public store is reported once, as classification.unknown', () => {
  const store = makeStore({ config: PUBLIC, records: [{ id: 'EV-0101', classification: 'secret' }] });
  try {
    assert.deepEqual(codesOf(runCrap(['check', '--json'], { cwd: store.root })), ['classification.unknown']);
  } finally { store.cleanup(); }
});

test('a redaction block in a public store is an error at its opening marker', () => {
  const claim = 'Public text.\n\n<!-- crap:redact -->\nA secret.\n<!-- /crap:redact -->\n\nMore text. <!--CRAP:Redact--> inline <!-- /crap:redact -->';
  const store = makeStore({ config: PUBLIC, records: [{ id: 'EV-0101', sections: { Claim: claim } }] });
  try {
    const r = runCrap(['check', '--json'], { cwd: store.root });
    assert.equal(r.status, 1, r.stdout);
    const problems = JSON.parse(r.stdout).problems;
    assert.deepEqual(problems.map((p) => [p.code, p.severity, p.id]), [['publication.redaction', 'error', 'EV-0101'], ['publication.redaction', 'error', 'EV-0101']]);
    const lines = fs.readFileSync(store.paths['EV-0101'], 'utf8').split('\n');
    assert.deepEqual(problems.map((p) => lines[p.line - 1]), ['<!-- crap:redact -->', 'More text. <!--CRAP:Redact--> inline <!-- /crap:redact -->']);
    assert.match(problems[0].message, /a "crap:redact" block in a public store publishes the text it marks, because redaction applies only to exports/);
    const human = runCrap(['check'], { cwd: store.root });
    assert.match(human.stdout, /EV-0101-[a-z-]+\.md:\d+ {2}a "crap:redact" block .*\[publication\.redaction\]/);
  } finally { store.cleanup(); }
});

test('a closing marker with no block open, and an unclosed block, are each reported', () => {
  for (const claim of ['Text <!-- /crap:redact --> more.', 'Text.\n\n<!-- crap:redact -->\nA secret, never closed.']) {
    const store = makeStore({ config: PUBLIC, records: [{ id: 'EV-0101', sections: { Claim: claim } }] });
    try {
      assert.deepEqual(codesOf(runCrap(['check', '--json'], { cwd: store.root })), ['publication.redaction'], claim);
    } finally { store.cleanup(); }
  }
});

test('a redaction marker shown in a code fence or inline code is not a marker', () => {
  const claim = [
    'Mark text with `<!-- crap:redact -->` and `<!-- /crap:redact -->`, or ``<!-- crap:redact -->`` in double backticks.',
    '',
    '```markdown',
    '<!-- crap:redact -->',
    'Shown, not hidden.',
    '<!-- /crap:redact -->',
    '```',
    '',
    '~~~~',
    '<!-- crap:redact -->',
    '```',
    'Still inside the tilde fence.',
    '~~~~',
    '',
    'In a tag: <abbr title="`"> and then `<!-- crap:redact -->` in code.',
  ].join('\n');
  const store = makeStore({ config: PUBLIC, records: [{ id: 'EV-0101', sections: { Claim: claim } }] });
  try {
    const r = runCrap(['check', '--strict', '--json'], { cwd: store.root });
    assert.equal(r.status, 0, r.stdout);
  } finally { store.cleanup(); }
});

test('what only looks like code does not hide a marker', () => {
  const cases = {
    'escaped backticks': 'An escaped \\`<!-- crap:redact -->\\` is not code.',
    'an unmatched backtick': 'One ` backtick, then <!-- crap:redact --> a marker.',
    'backticks of another length': 'A ``<!-- crap:redact -->` mismatched span.',
    'a backtick inside the comment': '<!-- crap:redact --> and a lone ` later.',
    'a span that crosses a blank line': 'A `span\n\n<!-- crap:redact -->\n\nthat` is not one.',
    'a span that crosses a line, which is read within one line': 'A `span\n<!-- crap:redact -->` is reported.',
    'a backtick in a tag': '<span title="`"><!-- crap:redact --></span> and `x`.',
    'an escaped angle bracket before a real marker': 'Text \\<b> then <!-- crap:redact --> `x`.',
    'a fence indented four spaces': 'Text.\n\n    ```\n<!-- crap:redact -->\n    ```',
    'a fence in a block quote': '> ```\n> <!-- crap:redact -->\n> ```',
    'a closed fence before it': '```\ncode\n```\n\n<!-- crap:redact -->',
    'a shorter closing fence': '````\ncode\n```\n````\n\n<!-- crap:redact -->',
    'spacing inside the comment': '<!--crap:redact-->',
  };
  for (const [name, claim] of Object.entries(cases)) {
    const store = makeStore({ config: PUBLIC, records: [{ id: 'EV-0101', sections: { Claim: claim } }] });
    try {
      assert.deepEqual(codesOf(runCrap(['check', '--json'], { cwd: store.root })), ['publication.redaction'], name);
    } finally { store.cleanup(); }
  }
});

test('crap new in a public store defaults to the first publishable classification', () => {
  const store = makeStore({ config: { ...PUBLIC, publishable: ['project', 'public'] } });
  try {
    const r = runCrap(['new', 'crap', 'A public decision'], { cwd: store.root });
    assert.equal(r.status, 0, r.stderr);
    const file = path.resolve(store.root, r.stdout.trim());
    assert.match(fs.readFileSync(file, 'utf8'), /^classification: project$/m);
    assert.match(path.basename(file), /^CRAP-R[0-9a-f]{24}-a-public-decision\.md$/);
    assert.equal(runCrap(['check', '--strict'], { cwd: store.root }).status, 0);
  } finally { store.cleanup(); }
  const only = makeStore({ config: PUBLIC });
  try {
    const r = runCrap(['new', 'piss', 'A public proposal'], { cwd: only.root });
    assert.equal(r.status, 0, r.stderr);
    assert.match(fs.readFileSync(path.resolve(only.root, r.stdout.trim()), 'utf8'), /^classification: public$/m);
  } finally { only.cleanup(); }
});

test('crap new --classification confidential in a public store exits 2, says the store is public and writes nothing', () => {
  const store = makeStore({ config: PUBLIC });
  try {
    const before = filesUnder(store.crapDir);
    const r = runCrap(['new', 'crap', 'A secret decision', '--classification', 'confidential'], { cwd: store.root });
    assert.equal(r.status, 2, r.stdout);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /^crap: this store is public \("public": true in crap\/config\.json\), so it cannot hold a confidential record; publishable: public/);
    const json = JSON.parse(runCrap(['new', 'crap', 'A secret decision', '--classification', 'confidential', '--json'], { cwd: store.root }).stdout);
    assert.equal(json.error.code, 'usage');
    assert.deepEqual(filesUnder(store.crapDir), before);
  } finally { store.cleanup(); }
});

test('in a store that is not public, a record that is not publishable is named by its id alone', () => {
  const store = makeStore({ config: PRIVATE });
  try {
    for (const classification of ['confidential', 'project']) {
      const r = runCrap(['new', 'crap', 'Acquire the rival company', '--classification', classification], { cwd: store.root });
      assert.equal(r.status, 0, r.stderr);
      assert.match(path.basename(r.stdout.trim()), /^CRAP-R[0-9a-f]{24}\.md$/, classification);
      assert.doesNotMatch(r.stdout, /rival/);
    }
    const open = runCrap(['new', 'crap', 'Acquire the rival company', '--classification', 'public'], { cwd: store.root });
    assert.match(path.basename(open.stdout.trim()), /^CRAP-R[0-9a-f]{24}-acquire-the-rival-company\.md$/);
    assert.equal(runCrap(['check', '--strict'], { cwd: store.root }).status, 0);
  } finally { store.cleanup(); }
});

test('"public" must be true or false, and a public store needs a publishable classification', () => {
  for (const [cfg, message] of [
    [{ ...PUBLIC, public: 'yes' }, /^public must be true or false$/],
    [{ ...PUBLIC, public: 1 }, /^public must be true or false$/],
    [{ ...PUBLIC, public: null }, /^public must be true or false$/],
    [{ ...PUBLIC, publishable: [] }, /^a public store needs at least one publishable classification$/],
  ]) {
    const store = makeStore({ config: cfg });
    try {
      for (const command of [['check'], ['list'], ['new', 'piss', 'A proposal']]) {
        const r = runCrap([...command, '--json'], { cwd: store.root });
        assert.equal(r.status, 2, `${JSON.stringify(cfg)} ${command[0]}`);
        const { error } = JSON.parse(r.stdout);
        assert.equal(error.code, 'config.invalid');
        assert.match(error.message, message);
      }
    } finally { store.cleanup(); }
  }
});

// The redaction check takes a fence that is never closed for text, so that it misses no marker. The section check takes it
// to run to the end of the body, as the Decision digest does, so the sections after it are missing.
const HIDDEN = ['section.missing', 'section.missing'];

test('an unclosed fence is not code, so the markers after it are reported', () => {
  const store = makeStore({ config: PUBLIC, records: [{ id: 'EV-0101', sections: { Claim: 'Example:\n\n```\n<!-- crap:redact -->secret<!-- /crap:redact -->' } }] });
  try {
    assert.deepEqual(codesOf(runCrap(['check', '--json'], { cwd: store.root })), ['publication.redaction', ...HIDDEN]);
  } finally { store.cleanup(); }
});

test('a fence inside an HTML comment does not hide a later marker', () => {
  for (const [claim, sections] of [['<!-- note\n```\n-->\n\n<!-- crap:redact -->\nsecret', HIDDEN], ['<!-- note\n```\n-->\n<!-- crap:redact -->\nsecret\n```', []]]) {
    const store = makeStore({ config: PUBLIC, records: [{ id: 'EV-0101', sections: { Claim: claim } }] });
    try {
      assert.deepEqual(codesOf(runCrap(['check', '--json'], { cwd: store.root })), ['publication.redaction', ...sections], claim);
    } finally { store.cleanup(); }
  }
});

test('any other mention of crap:redact outside code is reported once, at its line', () => {
  const cases = {
    'an empty comment, <!-->, before a marker': 'Text <!--> <!-- crap:redact --> secret',
    'an empty comment, <!--->, before a marker': 'Text <!---> <!-- crap:redact --> secret',
    'an unclosed comment that swallows a marker': 'Text <!-- note <!-- crap:redact --> secret',
    'an unclosed comment at the end': 'Text <!-- note crap:redact',
    'a backslash-escaped marker': 'Text \\<!-- crap:redact --> secret',
    'a code span inside an HTML block': '<div>\n`<!-- crap:redact -->`\n</div>',
    'a marker over two block-quoted lines': '> <!--\n> crap:redact -->\n> secret',
    'a comment with other words': 'Text <!-- crap:redact this -->',
    'plain text in another case': 'See CRAP:Redact in the governance document.',
  };
  for (const [name, claim] of Object.entries(cases)) {
    const store = makeStore({ config: PUBLIC, records: [{ id: 'EV-0101', sections: { Claim: claim } }] });
    try {
      const r = runCrap(['check', '--json'], { cwd: store.root });
      const problems = JSON.parse(r.stdout).problems;
      assert.deepEqual(problems.map((p) => p.code), ['publication.redaction'], name);
      const lines = fs.readFileSync(store.paths['EV-0101'], 'utf8').split('\n');
      assert.match(lines[problems[0].line - 1], /crap:redact/i, name);
    } finally { store.cleanup(); }
  }
  const store = makeStore({ config: PUBLIC, records: [{ id: 'EV-0101', sections: { Claim: 'One crap:redact.\n\nTwo crap:redact, and `crap:redact` in code.' } }] });
  try {
    const problems = JSON.parse(runCrap(['check', '--json'], { cwd: store.root }).stdout).problems;
    assert.equal(problems.length, 2);
    assert.match(problems[0].message, /^mentions crap:redact outside code; a public store cannot hold redaction markers/);
    assert.equal(problems[1].line, problems[0].line + 2);
  } finally { store.cleanup(); }
});

test('crap/README.md and other Markdown files under a public store are checked for markers', () => {
  const files = {
    'crap/README.md': '# Records\n\n<!-- crap:redact -->\nsecret\n<!-- /crap:redact -->\n',
    'crap/notes.md': 'Text.\n\nA crap:redact mention.\n',
    'crap/piss/lane/x.md': 'Shown as `<!-- crap:redact -->`, in code.\n',
  };
  const store = makeStore({ config: PUBLIC, records: [{ id: 'EV-0101' }], files });
  try {
    const r = runCrap(['check', '--json'], { cwd: store.root });
    assert.equal(r.status, 1, r.stdout);
    const problems = JSON.parse(r.stdout).problems.filter((p) => p.code === 'publication.redaction');
    assert.deepEqual(problems.map((p) => [p.file, p.line]), [['crap/README.md', 3], ['crap/notes.md', 3]]);
  } finally { store.cleanup(); }
  const quiet = makeStore({ config: PRIVATE, records: [{ id: 'EV-0101' }], files });
  try {
    const r = runCrap(['check', '--json'], { cwd: quiet.root });
    assert.deepEqual(codesOf(r).filter((c) => c.startsWith('publication.')), []);
  } finally { quiet.cleanup(); }
});

test('the scan takes linear time on hostile input', () => {
  const inputs = {
    'a comment of 200 KB of white space': `<!--${' '.repeat(200000)}x-->`,
    '20,000 markers': '<!-- crap:redact -->x<!-- /crap:redact -->\n'.repeat(20000),
    '20,000 mentions': 'crap:redact '.repeat(20000),
    'unmatched backtick runs': '` `` ``` `````'.repeat(20000),
    'unclosed fences of falling length': Array.from({ length: 600 }, (_, i) => '`'.repeat(603 - i)).join('\n'),
    'unclosed comment openings': '<!--'.repeat(50000),
    'a tag that never closes': `<a${' b'.repeat(100000)}`,
  };
  for (const [name, text] of Object.entries(inputs)) {
    const start = process.hrtime.bigint();
    scanRedaction(text);
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    assert.ok(ms < 500, `${name}: ${ms.toFixed(0)} ms`);
  }
  assert.equal(scanRedaction('<!-- crap:redact -->x<!-- /crap:redact -->\n'.repeat(20000)).markers.length, 40000);
});

test('publishable defaults to "public" only where the store has that classification', () => {
  const store = makeStore({ config: { classifications: ['open', 'internal'] }, records: [{ id: 'EV-0101', classification: 'open' }] });
  try {
    assert.deepEqual(loadConfig(store.crapDir).publishable, []);
    assert.equal(runCrap(['check', '--strict'], { cwd: store.root }).status, 0);
    const r = runCrap(['new', 'piss', 'A proposal', '--classification', 'open'], { cwd: store.root });
    assert.equal(r.status, 0, r.stderr);
    assert.match(path.basename(r.stdout.trim()), /^PISS-R[0-9a-f]{24}\.md$/);
  } finally { store.cleanup(); }
  const withPublic = makeStore({ config: { classifications: ['public', 'internal'] } });
  try {
    assert.deepEqual(loadConfig(withPublic.crapDir).publishable, ['public']);
  } finally { withPublic.cleanup(); }
});

test('an explicit publishable must be a subset of the classifications, and a public store needs one', () => {
  for (const [cfg, message] of [
    [{ classifications: ['open', 'internal'], publishable: ['public'] }, /^publishable "public" is not a classification$/],
    [{ classifications: ['open', 'internal'], public: true }, /^a public store needs at least one publishable classification$/],
  ]) {
    const store = makeStore({ config: cfg });
    try {
      const r = runCrap(['check', '--json'], { cwd: store.root });
      assert.equal(r.status, 2, JSON.stringify(cfg));
      const { error } = JSON.parse(r.stdout);
      assert.equal(error.code, 'config.invalid');
      assert.match(error.message, message);
    } finally { store.cleanup(); }
  }
});
