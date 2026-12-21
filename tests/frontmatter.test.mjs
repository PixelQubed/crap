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
import { parseRecord, formatFrontMatter, formatScalar, formatList, FrontMatterError } from '../lib/frontmatter.mjs';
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
    [['title: trailing '], { title: 'trailing' }, [2], /starts or ends with a space/],
    [['title:\tx'], { title: 'x' }, [2], /followed by one space/],
    [['title: a\tb'], { title: 'a\tb' }, [2], /a tab cannot be in front matter.*cannot be written/],
    [['refs: [a,b]'], { refs: ['a', 'b'] }, [2], /separated by ", "/],
    [['refs: [ a ]'], { refs: ['a'] }, [2], /starts or ends with a space/],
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
