// crap new stores a title exactly or refuses it, writes neutral defaults, and never leaves a partial record.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseRecord, formatFrontMatter } from '../lib/frontmatter.mjs';
import { DEFAULT_CONFIG, CrapError } from '../lib/records.mjs';
import { prepareRecord, writeNew } from '../lib/writer.mjs';
import { titleProblem } from '../lib/text.mjs';
import { makeStore, runCrap, removeTmp } from './helpers.mjs';

/** Every file under a folder, relative to it, with / separators. */
const filesUnder = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile()).map((e) => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join('/')).sort();

/** Run crap new in a store and return the created record, or the failed result. */
function create(store, args) {
  const r = runCrap(['new', ...args], { cwd: store.root });
  if (r.status !== 0) return { r };
  const file = path.resolve(store.root, r.stdout.trim());
  return { r, file, data: parseRecord(fs.readFileSync(file, 'utf8')).data };
}

// Text that JavaScript replacement patterns, a second substitution pass or the front-matter parser would change.
const EXACT = [
  'Cost $& more', 'Use $` prefix', "Use $' suffix", 'Cost $$5', 'Group $1 kept',
  '{{id}}', '{{title}}', '{{date}}', 'Budget $& {{date}}',
  '[UI] Cache choice', '"Fast" vs "Safe"', '"Quoted start', "'Single' quotes", '#tag', 'a: b', 'x, y',
  '- a dash', '--force x', 'Ends with a colon:', 'A back\\slash and "quote"', 'It\'s "both"',
];

test('titles that replacement patterns, placeholders or quoting would change are stored exactly and pass check', () => {
  const store = makeStore();
  try {
    for (const title of EXACT) {
      // After "--", a title is never read as an option, even when it starts with "-".
      const { r, data } = create(store, ['piss', '--', title]);
      assert.equal(r.status, 0, `${JSON.stringify(title)}: ${r.stderr}`);
      assert.equal(data.title, title);
    }
    const check = runCrap(['check', '--links', '--strict'], { cwd: store.root });
    assert.equal(check.status, 0, check.stdout);
    assert.match(check.stdout, new RegExp(`${EXACT.length} records, no problems`));
  } finally { store.cleanup(); }
});

test('a title with no ASCII letters or digits gives <id>.md and is stored exactly', () => {
  const store = makeStore();
  try {
    // U+200D joins emoji sequences and U+FE0F selects emoji presentation; both are allowed.
    for (const title of ['缓存的选择', 'キャッシュ', '🚀🚀🚀', '😀'.repeat(120), '👩\u200d💻 ❤\ufe0f']) {
      const { r, file, data } = create(store, ['crap', title]);
      assert.equal(r.status, 0, r.stderr);
      assert.equal(path.basename(file), `${data.id}.md`);
      assert.equal(data.title, title);
    }
    const check = runCrap(['check', '--strict'], { cwd: store.root });
    assert.equal(check.status, 0, check.stdout);
  } finally { store.cleanup(); }
});

const REJECTED = {
  'a carriage return': 'Cache\rchoice',
  'CR LF': 'Cache\r\nchoice',
  'a line feed': 'Cache\nchoice',
  'a tab': 'Cache\tchoice',
  'U+2028': 'Cache\u2028choice',
  'an ANSI escape': '\u001b[31mAccepted\u001b[0m',
  'U+202E': 'Cache \u202echoice',
  'U+2067': 'Cache \u2067choice',
  'a C1 control': 'Cache\u0085choice',
  'white space only': '   ',
  'an empty title': '',
  'two characters': 'ab',
  'two emoji': '🚀🚀',
  '121 code points': '😀'.repeat(121),
  'a relative link': 'See [the spec](../spec.md)',
  'U+2029': 'Cache\u2029choice',
  'a zero-width space': 'Cache\u200bchoice',
  'a left-to-right mark': 'Cache\u200echoice',
  'an Arabic letter mark': 'Cache\u061cchoice',
  'a word joiner': 'Cache\u2060choice',
  'a byte order mark inside': 'Cache\ufeffchoice',
  'a soft hyphen': 'Cache\u00adchoice',
  'a tag character': 'Cache\u{e0041}choice',
  'a leading space': ' Cache choice',
  'a trailing space': 'Cache choice ',
  'a trailing no-break space': 'Cache choice\u00a0',
};

for (const [name, title] of Object.entries(REJECTED)) {
  test(`a title with ${name} is refused with exit 2 and nothing is created`, () => {
    const store = makeStore();
    try {
      const before = filesUnder(store.root);
      const r = runCrap(['new', 'crap', '--', title], { cwd: store.root });
      assert.equal(r.status, 2, r.stdout);
      assert.match(r.stderr, /^crap: .+\n$/);
      assert.equal(r.stdout, '');
      assert.deepEqual(filesUnder(store.root), before);
    } finally { store.cleanup(); }
  });
}

test('a carriage return cannot add a front-matter field', () => {
  const store = makeStore({ records: [{ id: 'SIGH-0001' }] });
  try {
    const before = filesUnder(store.root);
    const r = runCrap(['new', 'crap', 'x\rdeclassified_by: SIGH-0001'], { cwd: store.root });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /control or invisible formatting character \(\\u000d\)/);
    assert.deepEqual(filesUnder(store.root), before);
  } finally { store.cleanup(); }
});

// Arguments cannot carry NUL or unpaired surrogates, so these go to the writer directly.
test('the writer refuses NUL and text that is not valid Unicode', () => {
  for (const title of ['Cache\u0000choice', 'Cache \ud800 choice']) {
    assert.ok(titleProblem(title));
    assert.throws(() => prepareRecord({ type: 'decision', title, crapDir: 'crap', config: DEFAULT_CONFIG, date: '2026-12-20' }),
      (e) => e instanceof CrapError && e.code === 'usage');
  }
});

// A small, seeded generator, so a failure can be reproduced.
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const PIECES = ['a', 'b', 'Z', '7', ' ', ' ', '$', '$&', "$'", '$`', '$$', '{{', '}}', '{{id}}', '{{title}}', '{{date}}', '[', ']', '{', '}',
  '"', "'", ',', ', ', ':', ': ', '#', ' #', '-', '- ', '?', '|', '>', '*', '&', '!', '%', '@', '`', '\\', '\u00a0', '(', ')', '](', '\u200d',
  '日本', '缓存', 'é', 'שלום', '😀', '🚀', '❤\ufe0f'];
// Characters a title may not contain, mixed in now and then.
const UNSAFE = ['\u0000', '\t', '\r', '\n', '\u2028', '\u2029', '\u202a', '\u202b', '\u202c', '\u202d', '\u202e', '\u2066', '\u2068', '\u2069',
  '\u001b', '\u0080', '\u0085', '\u009f', '\u007f', '\u200b', '\u200e', '\u200f', '\u061c', '\u2060', '\ufeff', '\u00ad', '\u{e0041}'];
const pick = (next, list) => list[Math.floor(next() * list.length)];
const text = (next, max) => {
  let s = '';
  const n = Math.floor(next() * max);
  for (let i = 0; i < n; i++) s += pick(next, next() < 0.01 ? UNSAFE : PIECES);
  return s;
};

test('property: every random title is refused or read back exactly', () => {
  const next = random(20261220);
  let accepted = 0, refused = 0;
  for (let i = 0; i < 3000; i++) {
    const title = text(next, 50);
    const options = { type: pick(next, ['decision', 'proposal', 'challenge', 'authority', 'evidence']), title, crapDir: 'crap', config: DEFAULT_CONFIG, date: '2026-12-20' };
    if (titleProblem(title)) {
      assert.throws(() => prepareRecord(options), (e) => e instanceof CrapError && e.code === 'usage', JSON.stringify(title));
      refused++;
      continue;
    }
    const { text: record, file } = prepareRecord(options);
    assert.equal(parseRecord(record).data.title, title, JSON.stringify(title));
    assert.match(path.basename(file), /^[A-Z]+-R[0-9a-f]{24}(-[a-z0-9-]+)?\.md$/);
    accepted++;
  }
  // Both outcomes must be common, or the generator needs adjusting.
  assert.ok(accepted > 1000 && refused > 300, `${accepted} accepted, ${refused} refused`);
});

// What the front-matter grammar cannot hold: control characters, the tab, NEL, the line and paragraph separators, the byte
// order mark, and U+FFFE and U+FFFF. The writer refuses them, and an empty list item.
const UNWRITABLE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\ufeff\ufffe\uffff]/;

/** Format `data` and read it back: the same data, in the grammar. Returns false when the writer refused it, as it must. */
function roundTrip(data, label) {
  let written;
  try {
    written = formatFrontMatter(data);
  } catch (e) {
    const values = Object.values(data).flat();
    assert.ok(values.some((v) => UNWRITABLE.test(v)) || Object.values(data).some((v) => Array.isArray(v) && v.includes('')), `${label}: refused only what the grammar cannot hold (${e.message})`);
    return false;
  }
  const back = parseRecord(written);
  assert.deepEqual(back.data, data, label);
  assert.deepEqual(back.legacy, [], label);
  return true;
}

test('property: formatFrontMatter and parseRecord round-trip random lists and scalars', () => {
  const next = random(42);
  const value = () => text(next, 8).replace(/[\n\r\u2028\u2029]/g, '');
  let written = 0;
  for (let i = 0; i < 3000; i++) {
    const data = { title: value(), recipients: Array.from({ length: Math.floor(next() * 4) }, value), refs: [] };
    if (roundTrip(data, JSON.stringify(data))) written++;
  }
  assert.ok(written > 2000, `${written} written`);
});

test('property: whatever the parser reads, the formatter writes back as the same data, or refuses what the grammar cannot hold', () => {
  const next = random(7);
  let parsed = 0;
  for (let i = 0; i < 3000; i++) {
    const raw = text(next, 10).replace(/[\n\r\u2028\u2029]/g, '');
    const doc = next() < 0.5 ? `---\nk: ${raw}\n---\n` : `---\nk:\n  - ${raw}\n  - ${text(next, 4).replace(/[\n\r\u2028\u2029]/g, '')}\n---\n`;
    let data;
    try { data = parseRecord(doc).data; } catch { continue; }
    parsed++;
    roundTrip(data, JSON.stringify(doc));
  }
  assert.ok(parsed > 1000);
});

test('new records assert no author and no observation; --by sets proposed_by on decisions only', () => {
  const store = makeStore();
  try {
    assert.deepEqual(create(store, ['crap', 'A decision']).data.proposed_by, []);
    assert.equal(create(store, ['piss', 'A proposal']).data.origin, 'unknown');
    assert.equal(create(store, ['evidence', 'Some evidence']).data.origin, 'unknown');
    assert.deepEqual(create(store, ['crap', 'A human decision', '--by', 'human']).data.proposed_by, ['human']);
    assert.deepEqual(create(store, ['crap', '--by', 'agent', 'An agent decision']).data.proposed_by, ['agent']);
    const before = filesUnder(store.root);
    for (const args of [['piss', 'A proposal', '--by', 'human'], ['crap', 'A decision', '--by', 'robot'], ['crap', 'A decision', '--by']]) {
      const r = runCrap(['new', ...args], { cwd: store.root });
      assert.equal(r.status, 2, args.join(' '));
      assert.match(r.stderr, /--by/);
    }
    assert.deepEqual(filesUnder(store.root), before);
    const check = runCrap(['check', '--strict'], { cwd: store.root });
    assert.equal(check.status, 0, check.stdout);
  } finally { store.cleanup(); }
});

test('the classification comes from --classification or the configured list, never a guess', () => {
  const store = makeStore({ config: { classifications: ['open', 'internal'] } });
  try {
    const refused = runCrap(['new', 'crap', 'A decision'], { cwd: store.root });
    assert.equal(refused.status, 2);
    assert.match(refused.stderr, /no "project" classification; choose one with --classification/);
    assert.equal(runCrap(['new', 'crap', 'A decision', '--classification', 'secret'], { cwd: store.root }).status, 2);
    assert.deepEqual(filesUnder(path.join(store.crapDir, 'decisions')), []);
    const { r, data } = create(store, ['crap', '--classification', 'internal', 'A decision']);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(data.classification, 'internal');
    assert.equal(runCrap(['check', '--strict'], { cwd: store.root }).status, 0);
  } finally { store.cleanup(); }
});

test('an unknown --classification is refused in a store with the default list', () => {
  // A store made by hand has no config.json, so it is named, not searched for.
  const store = makeStore({ config: null });
  try {
    const r = runCrap(['new', 'piss', 'A proposal', '--classification', 'secret', store.root], { cwd: store.root });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /--classification "secret" is not in the default list/);
    assert.equal(create(store, ['piss', 'A proposal', '--classification', 'public', store.root]).data.classification, 'public');
  } finally { store.cleanup(); }
});

test('inspect prints list values so that they read back as the same items', () => {
  const store = makeStore({ records: [{ id: 'EV-0101', classification: 'restricted', recipients: '["QA, EU", Dev]', title: `'[UI] "Cache" #1'` }] });
  try {
    const r = runCrap(['inspect', 'EV-0101'], { cwd: store.root });
    assert.equal(r.status, 0, r.stderr);
    const front = r.stdout.slice(r.stdout.indexOf('---'));
    const { data } = parseRecord(front);
    assert.deepEqual(data.recipients, ['QA, EU', 'Dev']);
    assert.equal(data.title, '[UI] "Cache" #1');
  } finally { store.cleanup(); }
});

test('list, inspect and check show control and bidirectional characters as escapes', () => {
  const title = 'Cache \u202echoice \u001b[2K\u200b';
  const store = makeStore({ records: [{ id: 'EV-0101', title }, { id: 'EV-0102', title: 'X', classification: 'a\u202eb' }] });
  try {
    for (const args of [['list'], ['inspect', 'EV-0101'], ['check']]) {
      const r = runCrap(args, { cwd: store.root });
      assert.doesNotMatch(r.stdout + r.stderr, /[\u001b\u202e\u200b]/, args[0]);
      assert.match(r.stdout, args[0] === 'check' ? /a\\u202eb/ : /Cache \\u202echoice \\u001b\[2K\\u200b/, args[0]);
    }
    // JSON output escapes them too, and still parses to the stored text.
    const json = runCrap(['check', '--json'], { cwd: store.root }).stdout;
    assert.doesNotMatch(json, /[\u001b\u202e\u200b]/);
    assert.match(json, /a\\u202eb/);
    assert.ok(JSON.parse(json).problems.some((p) => p.message.includes('a\u202eb')));
  } finally { store.cleanup(); }
});

test('new leaves no temporary file, and a stale one is a store.temporary warning', () => {
  const store = makeStore();
  try {
    const { r } = create(store, ['crap', 'A decision']);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(filesUnder(store.crapDir).filter((f) => path.posix.basename(f).startsWith('.')), []);
    const stale = path.join(store.crapDir, 'decisions', '.CRAP-R0123456789abcdef01234567.tmp-0a1b2c3d');
    fs.writeFileSync(stale, '---\n');
    const check = runCrap(['check'], { cwd: store.root });
    assert.equal(check.status, 0, check.stdout);
    assert.match(check.stdout, /warning: a temporary file left by an interrupted "crap new".*\[store\.temporary\]/);
    assert.equal(runCrap(['check', '--strict'], { cwd: store.root }).status, 1);
  } finally { store.cleanup(); }
});

test('writeNew never replaces a file and removes its temporary file when it fails', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'crap-write-'));
  try {
    const id = 'CRAP-R0123456789abcdef01234567';
    const file = path.join(dir, `${id}.md`);
    writeNew(file, 'first\n', id);
    assert.throws(() => writeNew(file, 'second\n', id), (e) => e instanceof CrapError && /already exists/.test(e.message));
    assert.equal(fs.readFileSync(file, 'utf8'), 'first\n');
    assert.deepEqual(fs.readdirSync(dir), [`${id}.md`]);
    // A folder that does not exist fails before anything is created.
    assert.throws(() => writeNew(path.join(dir, 'missing', `${id}.md`), 'x\n', id));
    assert.deepEqual(fs.readdirSync(dir), [`${id}.md`]);
  } finally { removeTmp(dir); }
});

test('a record path over 259 characters on Windows gives a warning and is still created', { skip: process.platform !== 'win32' && 'only Windows limits path length' }, () => {
  const store = makeStore();
  try {
    const project = path.join(store.root, ...Array.from({ length: 4 }, (_, i) => `${i}${'p'.repeat(49)}`));
    fs.mkdirSync(path.join(project, 'crap', 'decisions'), { recursive: true });
    const r = runCrap(['new', 'crap', 'A decision with a long enough title to need a long slug', project], { cwd: store.root });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stderr, /^crap: warning: the new record's path is \d+ characters long/);
    assert.ok(fs.existsSync(path.resolve(store.root, r.stdout.trim())));
  } finally { store.cleanup(); }
});

/** Replace fs[name] while fn runs. The writer uses the same fs module object, so it sees the replacement. */
function patched(name, replacement, fn) {
  const original = fs[name];
  fs[name] = replacement(original);
  try { return fn(); } finally { fs[name] = original; }
}
const ID = 'CRAP-R0123456789abcdef01234567';
const temporaries = (dir) => fs.readdirSync(dir).filter((n) => n.startsWith('.'));

test('a temporary file that cannot be removed at once is removed on a retry, and the record is created', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'crap-write-'));
  try {
    let failures = 0;
    const leftover = patched('rmSync', (rm) => (...a) => { if (failures++ === 0) throw Object.assign(new Error('busy'), { code: 'EBUSY' }); return rm(...a); },
      () => writeNew(path.join(dir, `${ID}.md`), 'text\n', ID));
    assert.equal(leftover, null);
    assert.equal(fs.readFileSync(path.join(dir, `${ID}.md`), 'utf8'), 'text\n');
    assert.deepEqual(temporaries(dir), []);
  } finally { removeTmp(dir); }
});

test('a temporary file that cannot be removed is left behind without turning success into failure', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'crap-write-'));
  try {
    const leftover = patched('rmSync', () => () => { throw Object.assign(new Error('denied'), { code: 'EPERM' }); },
      () => writeNew(path.join(dir, `${ID}.md`), 'text\n', ID));
    assert.equal(fs.readFileSync(path.join(dir, `${ID}.md`), 'utf8'), 'text\n');
    assert.deepEqual(temporaries(dir), [path.basename(leftover)]);
    // A failed removal does not hide the original error either.
    assert.throws(() => patched('rmSync', () => () => { throw new Error('denied'); }, () => writeNew(path.join(dir, `${ID}.md`), 'again\n', ID)), /already exists/);
    assert.equal(fs.readFileSync(path.join(dir, `${ID}.md`), 'utf8'), 'text\n');
  } finally { removeTmp(dir); }
});

test('without hard links, the record is renamed into place, never over an existing file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'crap-write-'));
  try {
    const noLinks = () => () => { throw Object.assign(new Error('operation not supported'), { code: 'ENOTSUP' }); };
    const file = path.join(dir, `${ID}.md`);
    assert.equal(patched('linkSync', noLinks, () => writeNew(file, 'first\n', ID)), null);
    assert.equal(fs.readFileSync(file, 'utf8'), 'first\n');
    assert.deepEqual(temporaries(dir), []);
    assert.throws(() => patched('linkSync', noLinks, () => writeNew(file, 'second\n', ID)), /already exists/);
    assert.equal(fs.readFileSync(file, 'utf8'), 'first\n');
    assert.deepEqual(temporaries(dir), []);
  } finally { removeTmp(dir); }
});
