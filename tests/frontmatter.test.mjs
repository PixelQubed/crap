// The front-matter grammar (docs/spec/records.md#front-matter): what it reads, what it refuses, what earlier versions read
// that it reports as frontmatter.legacy, its delimiters, and the writer's round trip. Also the schema rules that came with
// it: calendar dates and fields scoped to their record type, and sections that ignore headings inside code fences.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseRecord, parseAsEarlier, formatFrontMatter, formatScalar, formatList, FrontMatterError } from '../lib/frontmatter.mjs';
import { digestOf, normaliseSection } from '../lib/binding.mjs';
import { checkRecords, DEFAULT_CONFIG, packageRoot } from '../lib/records.mjs';
import { assertSupported, isCalendarDate } from '../lib/schema.mjs';
import { prepareRecord } from '../lib/writer.mjs';
import { titleProblem } from '../lib/text.mjs';
import { makeStore, gitFixture, removeTmp } from './helpers.mjs';

const doc = (...lines) => `---\n${lines.join('\n')}\n---\nbody\n`;
const read = (...lines) => parseRecord(doc(...lines));
const F1 = { format: 1 };

test('the grammar reads plain, double-quoted and list values', () => {
  const cases = [
    [['title: Separate CRAP, PISS, SNITCH and SIGH'], { title: 'Separate CRAP, PISS, SNITCH and SIGH' }],
    [["title: It's a \"quote\" and a#hash, [x] {y}"], { title: 'It\'s a "quote" and a#hash, [x] {y}' }],
    [['title: a:b c'], { title: 'a:b c' }],
    [['title: "a: b # c"'], { title: 'a: b # c' }],
    [['title: "He said \\"no\\" \\\\ twice"'], { title: 'He said "no" \\ twice' }],
    [['title: ""'], { title: '' }],
    [['title: "-x"'], { title: '-x' }],
    [['title: 日本 😀 a\u200db é'], { title: '日本 😀 a\u200db é' }],
    [['refs: []'], { refs: [] }],
    [['refs: [a]'], { refs: ['a'] }],
    [['refs: [CRAP-0001, "b, c", "it\'s", "x\\"y"]'], { refs: ['CRAP-0001', 'b, c', "it's", 'x"y'] }],
    [['decides: [CRAP-0009@sha256:d3c2]'], { decides: ['CRAP-0009@sha256:d3c2'] }],
    [['refs:', '  - one', '  - "two, three"', '  - four: five'.replace(': ', ':')], { refs: ['one', 'two, three', 'four:five'] }],
    [['a: x', 'b:', '  - y', 'c: z'], { a: 'x', b: ['y'], c: 'z' }],
    [['sha_256: x'], { sha_256: 'x' }],
    [['constructor: x', 'tostring: y'], { constructor: 'x', tostring: 'y' }],
  ];
  for (const [lines, data] of cases) {
    const r = read(...lines);
    assert.deepEqual(r.data, data, lines.join(' | '));
    assert.deepEqual(r.legacy, [], lines.join(' | '));
  }
});

test('front matter that no version reads is parse.frontmatter', () => {
  for (const lines of [
    ['title:value'], ['Title: x'], ['title'], ['  key: value'], ['nested:', '  key: value'], ['- x'], ['a: x', '  - y'],
    ['refs: [a, b'], ['a-b: x'], ['1a: x'],
  ]) assert.throws(() => read(...lines), FrontMatterError, lines.join(' | '));
  assert.throws(() => parseRecord('no front matter'), /a record must start with/);
});

test('duplicate keys are an error, also between the grammar and the looser form', () => {
  assert.throws(() => read('title: a', 'title: b'), /line 3: duplicate key "title"/);
  assert.throws(() => read('refs: [a]', 'refs:', '  - b'), /duplicate key "refs"/);
  assert.throws(() => read("title: 'a'", 'title: "a"'), /duplicate key "title"/);
});

test('each construct of the looser form is read as earlier versions read it, and reported at its line', () => {
  // [lines, data, the line numbers reported (the first front-matter line is line 2), a fragment of the first message]
  const cases = [
    [["title: 'Single quoted'"], { title: 'Single quoted' }, [2], /single quotes .* write the line as: title: Single quoted$/],
    [["title: 'It''s'"], { title: "It''s" }, [2], /with "''" as two quotes/],
    [["title: 'say \"hi\"'"], { title: 'say "hi"' }, [2], /write the line as: title: say "hi"$/],
    [["refs: ['a', b]"], { refs: ['a', 'b'] }, [2], /single quotes/],
    [['# a comment', 'title: x'], { title: 'x' }, [2], /"#" comment line/],
    [['title: x', '   # indented comment'], { title: 'x' }, [3], /"#" comment line/],
    [['title: x', '', 'status: y'], { title: 'x', status: 'y' }, [3], /blank line/],
    [['title:  two spaces'], { title: 'two spaces' }, [2], /followed by one space .* Write the line as: title: two spaces/],
    [['title: trailing '], { title: 'trailing' }, [2], /starts or ends with white space/],
    [['title:\tx'], { title: 'x' }, [2], /followed by one space/],
    [['title: a\tb'], { title: 'a\tb' }, [2], /a tab cannot be in front matter.*cannot be written/],
    [['refs: [a,b]'], { refs: ['a', 'b'] }, [2], /separated by ", "/],
    [['refs: [ a ]'], { refs: ['a'] }, [2], /starts or ends with white space/],
    [['refs: [a, ]'], { refs: ['a'] }, [2], /separated by ", "/],
    [['refs: [""]'], { refs: [] }, [2], /cannot be empty/],
    [['refs: [a"b, c"]'], { refs: ['a"b, c"'] }, [2], /must be in double quotes/],
    [['refs:', 'title: x'], { refs: [], title: 'x' }, [2], /"refs:" has no items.* "refs: \[\]"/],
    [['refs:'], { refs: [] }, [2], /has no items/],
    [['refs:', '   - a', '\t- b'], { refs: ['a', 'b'] }, [3, 4], /cannot read/],
    [['refs:', '  - ""'], { refs: [''] }, [3], /cannot be empty/],
    [['title: "C:\\x"'], { title: 'C:\\x' }, [2], /"\\x" is not an escape/],
    [['title: "unclosed'], { title: '"unclosed' }, [2], /no closing quote/],
    [['title: "a" b'], { title: '"a" b' }, [2], /text after the closing quote/],
    [['title: "a" b "c"'], { title: 'a" b "c' }, [2], /text after the closing quote/],
    [['title: &anchor'], { title: '&anchor' }, [2], /starts with "&"/],
    [['title: *alias'], { title: '*alias' }, [2], /starts with "\*"/],
    [['title: !tag x'], { title: '!tag x' }, [2], /starts with "!"/],
    [['title: |'], { title: '|' }, [2], /starts with "\|"/],
    [['title: a: b'], { title: 'a: b' }, [2], /contains ": "/],
    [['title: a #b'], { title: 'a #b' }, [2], /contains " #"/],
    [['title: ends:'], { title: 'ends:' }, [2], /ends with ":"/],
    [['title: -x'], { title: '-x' }, [2], /starts with "-"/],
    [['title: {a: b}'], { title: '{a: b}' }, [2], /starts with "\{"/],
  ];
  for (const [lines, data, at, message] of cases) {
    const r = read(...lines);
    assert.deepEqual(r.data, data, lines.join(' | '));
    assert.deepEqual(r.legacy.map((l) => l.line), at, lines.join(' | '));
    assert.match(r.legacy[0].message, message, lines.join(' | '));
  }
});

test('frontmatter.legacy is a warning in a store of format 0 and an error from format 1, and the record is still read', () => {
  const raw = "---\nid: EV-0101\ntype: evidence\ntitle: 'A quoted title'\n# a comment\nstatus: current\ndate: 2026-12-20\nclassification: public\norigin: observed\nverification: unverified\n---\n\n# EV-0101\n\n## Claim\n\nText.\n\n## Source\n\nText.\n\n## Reproduction\n\nText.\n";
  for (const [config, severity] of [[null, 'warning'], [{ format: 0 }, 'warning'], [F1, 'error']]) {
    const store = makeStore({ config, records: [{ id: 'EV-0101', raw }] });
    try {
      const { records, problems } = checkRecords(store.crapDir);
      assert.equal(records[0].data.title, 'A quoted title');
      assert.deepEqual(problems.map((p) => [p.code, p.severity, p.line, p.id]), [['frontmatter.legacy', severity, 4, 'EV-0101'], ['frontmatter.legacy', severity, 5, 'EV-0101']]);
      assert.match(problems[0].message, /Use double quotes.*write the line as: title: A quoted title$/);
    } finally { store.cleanup(); }
  }
});

test('the delimiters are lines of exactly "---"', () => {
  assert.throws(() => parseRecord('--- \nid: x\n---\n'), /line 1: the first line must be exactly "---", with nothing after it/);
  assert.throws(() => parseRecord('----\nid: x\n---\n'), /line 1: the first line must be exactly "---", not "----"/);
  assert.throws(() => parseRecord('---x\nid: x\n---\n'), /line 1: the first line must be exactly "---"/);
  for (const close of ['--- ', '----', '---x', '---\t']) {
    assert.throws(() => parseRecord(`---\nid: x\n${close}\nbody\n`), new RegExp(`line 3: "${close.replace('\t', '\\t')}" is not a front-matter delimiter`), JSON.stringify(close));
    // Even with a real delimiter after it, a line that only looks like one is not front matter.
    assert.throws(() => parseRecord(`---\nid: x\n${close}\n---\nbody\n`), /line 3: .* is not a front-matter delimiter/, JSON.stringify(close));
  }
  assert.throws(() => parseRecord('---\nid: x\n'), /front matter is not closed with a line that is exactly "---"/);
  assert.throws(() => parseRecord('---\nid: x\n...\n---\n'), /line 3: cannot read "\.\.\."/);
  // A byte order mark, CR LF and an empty block are fine; the body starts after the closing line.
  assert.deepEqual(parseRecord('\ufeff---\r\nid: x\r\n---\r\n\r\n# Body\r\n'), { data: { id: 'x' }, body: '\n# Body\n', bodyLine: 4, legacy: [] });
  assert.deepEqual(parseRecord('---\n---\n'), { data: {}, body: '', bodyLine: 3, legacy: [] });
  assert.deepEqual(parseRecord('---\nid: x\n---'), { data: { id: 'x' }, body: '', bodyLine: 4, legacy: [] });
});

test('a date must exist in the calendar', () => {
  for (const ok of ['2026-12-20', '2024-02-29', '2000-02-29', '2026-01-31', '0001-01-01']) assert.ok(isCalendarDate(ok), ok);
  for (const bad of ['2026-02-31', '2026-02-29', '1900-02-29', '2026-13-01', '2026-00-10', '2026-04-31', '2026-01-00', '2026-1-01', '2026-01-01T00:00', '２０２６-01-01'])
    assert.ok(!isCalendarDate(bad), bad);
  const store = makeStore({ records: [{ id: 'EV-0101', date: '2026-02-31' }, { id: 'EV-0102', date: '2026-2-1' }, { id: 'EV-0103', date: '2024-02-29' }] });
  try {
    const problems = checkRecords(store.crapDir).problems.map((p) => [p.code, p.id, p.message]);
    assert.deepEqual(problems, [
      ['schema.invalid', 'EV-0101', 'date "2026-02-31" is not a date in the calendar, as YYYY-MM-DD'],
      ['schema.invalid', 'EV-0102', 'date "2026-2-1" does not match ^[0-9]{4}-[0-9]{2}-[0-9]{2}$'],
    ]);
  } finally { store.cleanup(); }
});

test('a heading inside a code fence is not a section', () => {
  const sections = (body) => {
    const store = makeStore({ records: [{ id: 'EV-0101', body }] });
    try {
      return checkRecords(store.crapDir).problems.map((p) => [p.code, p.message]);
    } finally { store.cleanup(); }
  };
  const missing = (s) => ['section.missing', `missing section "## ${s}"`];
  assert.deepEqual(sections('# EV-0101\n\n## Claim\n\nText.\n\n## Source\n\nText.\n\n## Reproduction\n\nText.\n'), []);
  assert.deepEqual(sections('# EV-0101\n\n## Claim\n\nText.\n\n## Source\n\n```markdown\n## Reproduction\n```\n'), [missing('Reproduction')]);
  assert.deepEqual(sections('# EV-0101\n\n~~~~\n## Claim\n~~~\n## Source\n~~~~\n\n## Reproduction\n'), [missing('Claim'), missing('Source')]);
  // A fence that is never closed runs to the end of the body, as for the Decision digest.
  assert.deepEqual(sections('# EV-0101\n\n## Claim\n\n```\n## Source\n\n## Reproduction\n'), [missing('Source'), missing('Reproduction')]);
  // Up to three spaces before "##" and a closing run of "#" are a heading, as for the digest; four spaces are not.
  assert.deepEqual(sections('# EV-0101\n\n   ## Claim ##\n\n## Source\n\n    ## Reproduction\n'), [missing('Reproduction')]);
});

test('a field is allowed only on the types that have it, and an unknown one fails closed, named', () => {
  const OWN = {
    decision: { proposed_by: ['agent'], authority: 'none' },
    proposal: { origin: 'inferred', verification: 'unverified', promoted_to: 'CRAP-0101' },
    challenge: { challenger: 'agent', challenged: 'human' },
    authority: { kind: 'decision', by: 'owner', decides: ['CRAP-0101'], revoked_by: 'SIGH-0102', revocation: 'void' },
    evidence: { origin: 'observed', verification: 'unverified', commits: ['0123abc'] },
  };
  const COMMON = { recipients: ['x'], refs: [], evidence: [], derived_from: [], supersedes: [], superseded_by: 'X-0001', declassified_by: 'SIGH-0102' };
  const PREFIX = { decision: 'CRAP', proposal: 'PISS', challenge: 'SNITCH', authority: 'SIGH', evidence: 'EV' };
  for (const [type, own] of Object.entries(OWN)) {
    const scope = (extra) => {
      const store = makeStore({ records: [{ id: `${PREFIX[type]}-0201`, type, ...extra }] });
      try {
        return checkRecords(store.crapDir).problems.filter((p) => p.code === 'schema.invalid' && /is not a (field|recognised field)/.test(p.message)).map((p) => p.message);
      } finally { store.cleanup(); }
    };
    // The record's own fields and the common ones are in scope (other rules may still apply to their values).
    assert.deepEqual(scope({ ...COMMON, ...own }), [], type);
    for (const [other, fields] of Object.entries(OWN)) for (const field of Object.keys(fields)) {
      if (field in own) continue;
      assert.deepEqual(scope({ [field]: fields[field] }), [`${field} is not a field of ${type} records`], `${field} on ${type} (from ${other})`);
    }
    // A field that no type has, such as one a later version adds, is refused by name.
    assert.deepEqual(scope({ review_by: '2027-01-01' }), ['review_by is not a recognised field'], type);
  }
});

test('CRAP\'s own records, the example project and the templates are in the grammar', () => {
  const files = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.md') && /^(CRAP|PISS|SNITCH|SIGH|EV)-/.test(e.name)) files.push(p);
    }
  };
  walk(path.join(packageRoot, 'crap'));
  walk(path.join(packageRoot, 'examples'));
  assert.ok(files.length > 50, `${files.length} records`);
  for (const t of ['decision', 'piss', 'snitch', 'sigh', 'evidence']) files.push(path.join(packageRoot, 'templates', `${t}.md`));
  for (const file of files) {
    const r = parseRecord(fs.readFileSync(file, 'utf8'));
    assert.deepEqual(r.legacy, [], path.relative(packageRoot, file));
    // What the grammar reads, the writer writes back the same way.
    assert.deepEqual(parseRecord(formatFrontMatter(r.data)).data, r.data, path.relative(packageRoot, file));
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
// Pieces that YAML, Markdown or the grammar give a meaning: quotes, backslashes, colons, "#", brackets, commas, leading
// dashes, and Unicode, including the zero-width joiner of emoji sequences.
const PIECES = ['a', 'Z', '7', ' ', ' ', '"', '\\', '\\"', '\\\\', "'", "''", ':', ': ', '#', ' #', '[', ']', '{', '}', ',', ', ', '-', '- ', '--',
  '?', '|', '>', '*', '&', '!', '%', '@', '`', '...', '---', '@sha256:', '日本', 'é', 'שלום', '😀', '👩\u200d💻', '\u200d', '\u00a0', '\u202e'];
const piece = (next) => PIECES[Math.floor(next() * PIECES.length)];
const value = (next, max) => Array.from({ length: Math.floor(next() * max) }, () => piece(next)).join('');

test('property: every value the writer writes reads back as the same value, in the grammar', () => {
  const next = random(20261221);
  let quoted = 0, plain = 0;
  for (let i = 0; i < 5000; i++) {
    const data = { title: value(next, 10), refs: Array.from({ length: Math.floor(next() * 4) }, () => value(next, 6) || 'x'), recipients: [] };
    const text = formatFrontMatter(data);
    const back = parseRecord(`${text}\n`);
    assert.deepEqual(back.data, data, text);
    assert.deepEqual(back.legacy, [], text);
    if (text.split('\n')[1].startsWith('title: "')) quoted++; else plain++;
  }
  assert.ok(quoted > 1000 && plain > 500, `${quoted} quoted, ${plain} plain`);
});

test('property: a title that crap new accepts is stored exactly, in the grammar', () => {
  const next = random(8);
  let accepted = 0;
  for (let i = 0; i < 2000; i++) {
    const title = value(next, 12);
    if (titleProblem(title)) continue;
    const { text } = prepareRecord({ type: 'decision', title, crapDir: 'crap', config: DEFAULT_CONFIG, date: '2026-12-21' });
    const back = parseRecord(text);
    assert.equal(back.data.title, title);
    assert.deepEqual(back.legacy, [], title);
    accepted++;
  }
  assert.ok(accepted > 1000, `${accepted} accepted`);
});

test('values that YAML reads otherwise are quoted, and values it reads as the same text are plain', () => {
  // Read as YAML, each of these as a plain value would be a mapping, a comment, an anchor, an alias, a tag, a block scalar,
  // a flow collection, a quoted string, a sequence, a reserved indicator, or would lose its spaces.
  for (const v of ['a: b', 'a #b', '&a', '*a', '!a', '|', '>', '{a}', '[a]', "'a'", '"a"', '- a', '-a', '? a', '?a', ':a', ',a', '#a', '@a', '`a`', '%a', 'a:', ' a', 'a ', '']) {
    assert.match(formatScalar(v), /^".*"$/, JSON.stringify(v));
    // Written plain, it is not read back as the same text in the grammar.
    const r = read(`k: ${v}`, 'x: y');
    assert.ok(r.legacy.length > 0 || r.data.k !== v, JSON.stringify(v));
  }
  for (const v of ['a,b', 'a]', 'a[', 'a{', 'a}', "a'b", 'a"b', 'a: b', 'a #b', '-a']) assert.equal(formatList([v]), `[${formatScalar(v).startsWith('"') ? formatScalar(v) : `"${v.replace(/"/g, '\\"')}"`}]`, JSON.stringify(v));
  for (const v of ['CRAP-0001@sha256:0a', 'a:b', 'a#b', "It's", 'say "hi"', 'x, y', 'a [b] {c}', '日本', '😀', '👩\u200d💻', '2026-12-20', 'true', '...']) {
    assert.equal(formatScalar(v), v, JSON.stringify(v));
    assert.deepEqual(read(`k: ${v}`), { data: { k: v }, body: 'body\n', bodyLine: 4, legacy: [] });
  }
});

test('the writer refuses what the grammar cannot hold, and inspect shows it in quotes', () => {
  for (const v of ['a\tb', 'a\nb', 'a\rb', 'a\u0085b', 'a\u2028b', 'a\u2029b', 'a\u0000b', 'a\u001bb', 'a\u007fb', 'a\u009fb', 'a\ufeffb', 'a\uffffb', 'a\ud800b'])
    assert.throws(() => formatScalar(v), FrontMatterError, JSON.stringify(v));
  assert.throws(() => formatFrontMatter({ refs: ['a', ''] }), /list item cannot be empty/);
  assert.throws(() => formatFrontMatter({ Title: 'x' }), /cannot be a front-matter key/);
  assert.equal(formatFrontMatter({ title: 'a\tb', refs: [''] }, { lenient: true }), '---\ntitle: "a\tb"\nrefs: [""]\n---');
});

test('the schema interpreter refuses a format or a form of additionalProperties it does not assert', () => {
  assert.throws(() => assertSupported({ type: 'string', format: 'email' }), /unsupported format "email"/);
  assert.throws(() => assertSupported({ type: 'object', additionalProperties: { type: 'string' } }), /additionalProperties must be false/);
  assert.doesNotThrow(() => assertSupported({ type: 'object', propertyNames: { enum: ['a'] }, properties: { d: { type: 'string', format: 'date' } } }));
});

// History compares parsed values, so writing the same value in the grammar is not an edit of a human's record.
const isolated = fs.mkdtempSync(path.join(os.tmpdir(), 'crap-gitconfig-'));
fs.writeFileSync(path.join(isolated, 'empty'), '');
process.on('exit', () => removeTmp(isolated));
const cli = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../bin/crap.mjs');

test('rewriting a SIGH record\'s legacy front matter in the grammar is no change to history', () => {
  const sigh = [
    '---', 'id: SIGH-0101', 'type: authority', "title: 'Owner approves the cache'", 'status: active', "date: '2026-12-20'", 'classification: public',
    '# The owner, in the chat of 20 December', "kind: 'decision'", "by: 'the owner'", "decides: ['CRAP-0101']", '---', '',
    '# SIGH-0101', '', '## Statement', '', '> Use the cache.', '', '## Scope', '', 'The cache.', '',
  ].join('\n');
  const store = makeStore({ config: { format: 0 }, records: [{ id: 'CRAP-0101', status: 'accepted', authority: 'SIGH-0101' }, { id: 'SIGH-0101', raw: sigh, file: 'sigh/SIGH-0101-owner-approves-the-cache.md' }] });
  try {
    const git = gitFixture(store.root);
    assert.equal(git.commit('base').status, 0);
    assert.equal(git.git('tag', 'base').status, 0);
    const file = path.join(store.crapDir, 'sigh', 'SIGH-0101-owner-approves-the-cache.md');
    const { data, body } = parseRecord(fs.readFileSync(file, 'utf8'));
    fs.writeFileSync(file, `${formatFrontMatter(data)}\n${body}`);
    const after = fs.readFileSync(file, 'utf8');
    assert.match(after, /^title: Owner approves the cache$/m);
    assert.match(after, /^decides: \[CRAP-0101\]$/m);
    assert.ok(after.endsWith('\n## Statement\n\n> Use the cache.\n\n## Scope\n\nThe cache.\n'), 'the body is unchanged');
    const env = { ...process.env, GIT_CONFIG_GLOBAL: path.join(isolated, 'empty'), GIT_CONFIG_NOSYSTEM: '1' };
    const r = spawnSync(process.execPath, [cli, 'check', '--since', 'base', '--json', '--strict'], { cwd: store.root, env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(JSON.parse(r.stdout).problems, []);
  } finally { store.cleanup(); }
});

// --- Corrections after review ---

// The parser of the versions before this grammar, kept as a fixture (see its first lines).
const before = await import('./fixtures/frontmatter-before-grammar.mjs');
/** What the parser before the grammar reads, or null when it cannot. */
const readBefore = (text) => { try { return before.parseRecord(text); } catch { return null; } };
/** What this parser reads, or null when it cannot. */
const readNow = (text) => { try { return parseRecord(text); } catch { return null; } };

// Pieces for the comparison: what YAML, the grammar or JavaScript's trim() give a meaning, including spaces that are not
// U+0020, which the earlier versions removed from the ends of a value. No backslash: its meaning changed (below).
const OLD_PIECES = ['a', 'Z', '7', ' ', ' ', '  ', '"', "'", "''", ':', ': ', '#', ' #', '[', ']', '{', '}', ',', ', ', '-', '- ', '?', '|', '>',
  '*', '&', '!', '%', '@', '`', '\t', '\u00a0', '\u3000', '\u2000', '\u2005', '\u200a', '\u202f', '\u205f', '\u1680', '\u0085', '\ufeff',
  '\u000b', '\u000c', '\u0000', '\u2028', '日本', '😀', '\u200d', 'k:'];

test('differential: each line reads as the same value in this parser and the parser before the grammar', () => {
  const next = random(71);
  const pieces = (max) => Array.from({ length: Math.floor(next() * max) }, () => OLD_PIECES[Math.floor(next() * OLD_PIECES.length)]).join('');
  let both = 0, legacy = 0;
  for (let i = 0; i < 20000; i++) {
    const x = pieces(8), y = pieces(5);
    const front = [`k: ${x}`, `k:\n  - ${x}\n${pieces(3)}- ${y}`, `k: [${x}, ${y}]`, x, `k:${x}`][Math.floor(next() * 5)];
    // The delimiters are compared below.
    if (front.split('\n').some((l) => l.startsWith('---'))) continue;
    const text = `---\n${front}\n---\nbody\n`;
    const old = readBefore(text), now = readNow(text);
    if (!old) { assert.equal(now, null, `read now but not before: ${JSON.stringify(text)}`); continue; }
    assert.ok(now, `read before but not now: ${JSON.stringify(text)}`);
    assert.deepEqual(now.data, old.data, JSON.stringify(text));
    assert.equal(now.body, old.body);
    both++;
    if (now.legacy.length) legacy++;
  }
  assert.ok(both > 5000 && legacy > 2000 && both - legacy > 100, `${both} read by both, ${legacy} of them legacy`);
});

test('differential: spaces other than U+0020 at the ends of a value keep their earlier meaning, and are reported', () => {
  for (const sp of ['\u00a0', '\u3000', '\u2000', '\u2001', '\u2002', '\u2003', '\u2004', '\u2005', '\u2006', '\u2007', '\u2008', '\u2009', '\u200a', '\u202f', '\u205f', '\u1680']) {
    for (const lines of [[`title: x${sp}`], [`title: ${sp}x`], [`title:${sp}x`], ['refs:', `  - x${sp}`], [`refs: [x${sp}, y]`]]) {
      const text = doc(...lines);
      const old = readBefore(text), now = parseRecord(text);
      assert.deepEqual(now.data, old.data, JSON.stringify(lines));
      assert.equal(now.legacy.length, 1, JSON.stringify(lines));
    }
    // In double quotes, the space is part of the value, in both.
    assert.deepEqual(read(`title: "x${sp}"`).data, readBefore(doc(`title: "x${sp}"`)).data);
    assert.equal(formatScalar(`x${sp}`), `"x${sp}"`);
  }
});

test('differential: a backslash in double quotes is an escape now, where earlier versions kept it, as the specification says', () => {
  const cases = [['"a\\"b"', 'a\\"b', 'a"b'], ['"a\\\\b"', 'a\\\\b', 'a\\b'], ['"\\\\"', '\\\\', '\\']];
  for (const [value, then, now] of cases) {
    assert.equal(readBefore(doc(`title: ${value}`)).data.title, then, value);
    const r = read(`title: ${value}`);
    assert.equal(r.data.title, now, value);
    assert.deepEqual(r.legacy, [], value);
  }
  // A backslash before anything else is not an escape, and keeps its earlier meaning, reported.
  assert.deepEqual(read('title: "C:\\temp"').data, readBefore(doc('title: "C:\\temp"')).data);
  // Earlier writers never wrote one: they quoted a value with a quote or a backslash in single quotes.
  assert.equal(before.formatFrontMatter({ title: '#a "b" \\ c' }), "---\ntitle: '#a \"b\" \\ c'\n---");
  assert.equal(before.formatFrontMatter({ title: '#a \\ c' }), "---\ntitle: '#a \\ c'\n---");
});

test('parseAsEarlier reads a whole record as the parser before the grammar did, delimiters included', () => {
  const docs = [
    '---\nid: x\n--- \n\n# Body\n', '---\nid: x\n----\nbody\n', '---\nid: x\n---x\nbody', '---\nid: x\n---\n',
    "\ufeff---\r\ntitle: 'It''s'\r\n# c\r\n\r\nrefs: [a,b]\r\n---\r\nbody\r\n", '---\ntitle: a\n', 'no front matter', '--- \nid: x\n---\n',
    '---\nrefs:\n  - a\n  - b\nx: [y\n---\n',
  ];
  for (const text of docs) {
    const old = readBefore(text);
    let got = null;
    try { got = parseAsEarlier(text); } catch (e) { assert.ok(e instanceof FrontMatterError); }
    assert.deepEqual(got, old, JSON.stringify(text));
  }
});

test('a lone CR, a byte order mark and a legacy line together', () => {
  const r = parseRecord("\ufeff---\rid: x\rtitle: 'Quoted'\r---\r\r# Body\r");
  assert.deepEqual(r.data, { id: 'x', title: 'Quoted' });
  assert.deepEqual(r.legacy.map((l) => l.line), [3]);
  assert.equal(r.body, '\n# Body\n');
  assert.equal(r.bodyLine, 5);
});

test('the hint for an empty legacy list item is to remove the line, which is in the grammar', () => {
  const r = read('refs:', '  - ""', '  - a');
  assert.deepEqual(r.data, { refs: ['', 'a'] });
  assert.match(r.legacy[0].message, /cannot be empty; .*Remove the line, since a list item cannot be empty$/);
});

test('a field outside its type is reported as that, before what is wrong with its value', () => {
  const store = makeStore({ records: [{ id: 'EV-0101', authority: '5' }, { id: 'EV-0102', kind: 'nonsense', date: '2026-02-30' }] });
  try {
    assert.deepEqual(checkRecords(store.crapDir).problems.filter((p) => p.code === 'schema.invalid').map((p) => [p.id, p.message]), [
      ['EV-0101', 'authority is not a field of evidence records'],
      ['EV-0102', 'date "2026-02-30" is not a date in the calendar, as YYYY-MM-DD'],
      ['EV-0102', 'kind is not a field of evidence records'],
    ]);
  } finally { store.cleanup(); }
});

test('a title with U+FFFE or U+FFFF is a usage error, as is any value the front matter cannot hold', () => {
  for (const c of ['\ufffe', '\uffff']) assert.match(titleProblem(`abc${c}`), /a non-character \(\\uff/);
  const store = makeStore();
  try {
    const r = spawnSync(process.execPath, [cli, 'new', 'crap', 'abc\uffff', '--json'], { cwd: store.root, encoding: 'utf8' });
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.equal(JSON.parse(r.stdout).error.code, 'usage');
    // A configured classification with a tab in it cannot be written either: the input is at fault, not the tool.
    assert.throws(() => prepareRecord({ type: 'evidence', title: 'A title', crapDir: 'crap', config: { ...DEFAULT_CONFIG, classifications: ['a\tb'], publishable: [] }, classification: 'a\tb', date: '2026-12-22' }),
      (e) => e.code === 'usage' && /could not be written: a front-matter value cannot contain a tab/.test(e.message));
  } finally { store.cleanup(); }
});

/** Run the CLI in `cwd` with an isolated Git configuration. */
const runIsolated = (cwd, ...args) => spawnSync(process.execPath, [cli, ...args], { cwd, env: { ...process.env, GIT_CONFIG_GLOBAL: path.join(isolated, 'empty'), GIT_CONFIG_NOSYSTEM: '1' }, encoding: 'utf8' });

test('frontmatter.legacy through the CLI: exit 1 at format 1, and at format 0 exit 0, or 1 with --strict', () => {
  for (const [config, plain] of [[F1, 1], [{ format: 0 }, 0]]) {
    const store = makeStore({ config, records: [{ id: 'EV-0101', title: "'Quoted'" }] });
    try {
      const r = runIsolated(store.root, 'check', '--json');
      assert.equal(r.status, plain, r.stdout);
      assert.deepEqual(JSON.parse(r.stdout).problems.map((p) => [p.code, p.severity, p.line]), [['frontmatter.legacy', plain ? 'error' : 'warning', 4]]);
      assert.equal(runIsolated(store.root, 'check', '--strict').status, 1);
      // list and inspect still show the record, read as before.
      const inspect = runIsolated(store.root, 'inspect', 'EV-0101');
      assert.match(inspect.stdout, /^title: Quoted$/m);
      assert.match(inspect.stderr, /\[frontmatter\.legacy\]/);
    } finally { store.cleanup(); }
  }
});

test('an unclosed fence before "## Decision" hides it: binding.digest, and crap accept refuses cleanly', () => {
  const body = ['# CRAP-0101', '## Problem', 'Text.', '## Human contribution', 'Text.', '## Agent contribution', 'Text.', '## Alternatives', '```', 'Text.',
    '## Challenges', 'Text.', '## Evidence', 'Text.', '## Decision', 'Text.', '## Consequences', 'Text.', '## Revisions', 'Text.'].join('\n\n');
  const store = makeStore({ config: F1, records: [
    { id: 'CRAP-0101', status: 'accepted', authority: 'SIGH-0101', body },
    { id: 'SIGH-0101', kind: 'acceptance', decides: [`CRAP-0101@sha256:${'0'.repeat(64)}`] },
  ] });
  try {
    const codes = checkRecords(store.crapDir).problems.map((p) => p.code);
    assert.ok(codes.includes('binding.digest'), codes.join(' '));
    // Challenges, Evidence, Decision, Consequences and Revisions are inside the fence.
    assert.equal(codes.filter((c) => c === 'section.missing').length, 5);
    const r = runIsolated(store.root, 'accept', 'CRAP-0101', '--json');
    assert.equal(r.status, 2);
    assert.deepEqual(Object.keys(JSON.parse(r.stdout).error), ['code', 'message']);
    assert.equal(JSON.parse(r.stdout).error.code, 'usage');
    assert.match(JSON.parse(r.stdout).error.message, /has no "## Decision" section/);
    assert.doesNotMatch(r.stdout + r.stderr, /\n\s+at /);
  } finally { store.cleanup(); }
});

/** A SIGH record whose front matter is closed by `close`, as text. */
const sighText = (close, statement = 'Use the cache.') => ['---', 'id: SIGH-0101', 'type: authority', 'title: Owner sets the cache', 'status: active', 'date: 2026-12-20',
  'classification: public', 'kind: objective', 'by: owner', close, '', '# SIGH-0101', '', '## Statement', '', `> ${statement}`, '', '## Scope', '', 'The cache.', ''].join('\n');
const SIGH_FILE = 'sigh/SIGH-0101-owner-sets-the-cache.md';

test('history reads an earlier SIGH record closed by "--- " or "----" as earlier versions did, and compares it', () => {
  for (const close of ['--- ', '----']) {
    const store = makeStore({ config: F1, records: [{ id: 'SIGH-0101', raw: sighText(close), file: SIGH_FILE }] });
    try {
      const git = gitFixture(store.root);
      assert.equal(git.commit('base').status, 0);
      assert.equal(git.git('tag', 'base').status, 0);
      const file = path.join(store.crapDir, ...SIGH_FILE.split('/'));
      // Only the delimiter corrected: nothing changed.
      fs.writeFileSync(file, sighText('---'));
      let r = runIsolated(store.root, 'check', '--since', 'base', '--json', '--strict');
      assert.equal(r.status, 0, r.stdout);
      // The Statement edited as well: the SIGH record existed at the revision, so it is history.digest.
      fs.writeFileSync(file, sighText('---', 'Use no cache.'));
      r = runIsolated(store.root, 'check', '--since', 'base', '--json');
      assert.deepEqual(JSON.parse(r.stdout).problems.map((p) => [p.code, p.id]), [['history.digest', 'SIGH-0101']], close);
    } finally { store.cleanup(); }
  }
});

test('history reports an earlier record that no version can read, and does not take its successor for a new record', () => {
  const V1 = 'Use SQLite.', V2 = 'Use a hosted database.';
  const acceptance = (text) => ['---', 'id: SIGH-0101', 'type: authority', 'title: Owner accepts the database', 'status: active', 'date: 2026-12-20',
    'classification: public', 'kind: acceptance', 'by: owner', `decides: [CRAP-0101@${digestOf(normaliseSection(text))}]`, '---', '', '# SIGH-0101', '',
    '## Statement', '', '> Yes.', '', '## Scope', '', 'The database.', ''].join('\n');
  const store = makeStore({ config: F1, records: [
    { id: 'CRAP-0101', status: 'accepted', authority: 'SIGH-0101', sections: { Decision: V1 } },
    { id: 'SIGH-0101', raw: acceptance(V1).replace('id: SIGH-0101', 'id SIGH-0101'), file: 'sigh/SIGH-0101-owner-accepts-the-database.md' },
  ] });
  try {
    const git = gitFixture(store.root);
    assert.equal(git.commit('base').status, 0);
    assert.equal(git.git('tag', 'base').status, 0);
    // The Decision text and the unreadable SIGH record are rewritten together.
    fs.writeFileSync(store.paths['CRAP-0101'], fs.readFileSync(store.paths['CRAP-0101'], 'utf8').replace(V1, V2));
    fs.writeFileSync(path.join(store.crapDir, 'sigh', 'SIGH-0101-owner-accepts-the-database.md'), acceptance(V2));
    const r = runIsolated(store.root, 'check', '--since', 'base', '--json');
    const problems = JSON.parse(r.stdout).problems.map((p) => [p.code, p.severity, p.file.replace(/^.*\/crap\//, 'crap/')]);
    assert.deepEqual(problems, [
      ['history.unreadable', 'warning', 'crap/sigh/SIGH-0101-owner-accepts-the-database.md'],
      ['history.decided', 'error', 'crap/decisions/CRAP-0101-a-decision-record.md'],
    ]);
    assert.equal(r.status, 1);
  } finally { store.cleanup(); }
});
