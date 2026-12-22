// The normalised Decision section and its digest, as docs/spec/sigh.md#binding-approval-to-a-decision defines them.
// The expected digests are fixed: any change to the normalisation must fail here, because it would break every
// acceptance already recorded. The first is the worked example in the specification.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decisionDigest, decisionSection, normaliseSection, digestOf } from '../lib/binding.mjs';

const BODY = [
  '# CRAP-0042: Set the log retention',
  '',
  '## Evidence',
  '',
  'None recorded.',
  '',
  '## Decision',
  '',
  'Keep audit logs for 7 days, then delete them.  ',
  'Apply the same period in every environment.',
  '',
  '## Consequences',
  '',
  'Older logs cannot be recovered.',
  '',
].join('\n');
const NORMALISED = 'Keep audit logs for 7 days, then delete them.\nApply the same period in every environment.\n';
const DIGEST = 'sha256:ff1bf1da650752462bc2ef41b224dc030bc17d4cae82460674cb09cf03dccad8';
const DIGEST_365 = 'sha256:000ced3616cf28c85eb2665b201d14acd8327bc1ec1e2cb9c966469e6ed4c3b0';

test('the worked example normalises to fixed text with a fixed digest', () => {
  assert.deepEqual(decisionDigest(BODY), { digest: DIGEST, normalised: NORMALISED });
  assert.equal(Buffer.byteLength(NORMALISED, 'utf8'), 90);
  assert.equal(decisionDigest(BODY.replace('7 days', '365 days')).digest, DIGEST_365);
});

test('line endings, trailing white space and blank lines at either end do not change the digest', () => {
  const variants = {
    'CRLF': BODY.replace(/\n/g, '\r\n'),
    'lone CR': BODY.replace(/\n/g, '\r'),
    'mixed endings': BODY.replace('them.  \n', 'them.\r\n').replace('environment.\n', 'environment.\r'),
    'trailing spaces and tabs': BODY.replace('environment.', 'environment. \t \t'),
    'no trailing spaces': BODY.replace('them.  ', 'them.'),
    'blank lines around the text': BODY.replace('## Decision\n\n', '## Decision\n\n\n   \n').replace('environment.\n', 'environment.\n\t\n\n'),
    'no blank lines around the text': BODY.replace('## Decision\n\n', '## Decision\n').replace('environment.\n\n', 'environment.\n'),
    'text after the last section': `${BODY}\nMore consequences.\n`,
    'a closing run of #': BODY.replace('## Decision', '## Decision ##'),
    'an indented heading': BODY.replace('## Decision', '   ## Decision'),
  };
  for (const [name, body] of Object.entries(variants)) assert.equal(decisionDigest(body).digest, DIGEST, name);
});

test('a change inside the section changes the digest; leading white space, case and inner blank lines count', () => {
  const variants = {
    'a word': BODY.replace('7 days', '8 days'),
    'leading space': BODY.replace('Apply', ' Apply'),
    'case': BODY.replace('Apply', 'apply'),
    'an inner blank line': BODY.replace('them.  \n', 'them.\n\n'),
    'a non-breaking space at the end of a line': BODY.replace('environment.', 'environment.\u00a0'),
  };
  for (const [name, body] of Object.entries(variants)) assert.notEqual(decisionDigest(body).digest, DIGEST, name);
});

test('the section runs to the next level-2 heading outside a code fence', () => {
  const fenced = BODY.replace('environment.\n', 'environment.\n\n```\n## Consequences\n```\n');
  assert.equal(decisionSection(fenced).text.includes('## Consequences\n```'), true);
  // A fence that is never closed runs to the end of the body, as a Markdown renderer shows it.
  const open = BODY.replace('environment.\n', 'environment.\n\n~~~~\n');
  assert.match(decisionSection(open).text, /Older logs cannot be recovered\./);
  // A level-3 heading does not end the section; a level-1 heading does not either.
  assert.match(decisionSection(BODY.replace('environment.\n', 'environment.\n\n### Detail\n\n# Aside\n')).text, /# Aside/);
  // "##" followed directly by text is not a heading.
  assert.match(decisionSection(BODY.replace('## Consequences', '##Consequences')).text, /Older logs/);
});

test('a body with no Decision section, or with more than one, has no digest', () => {
  assert.deepEqual(decisionDigest(BODY.replace('## Decision', '## Decided')), { problem: 'has no "## Decision" section' });
  assert.match(decisionDigest(`${BODY}\n## Decision\n\nKeep them for 365 days.\n`).problem, /has 2 "## Decision" sections/);
  // A "## Decision" line inside a code fence is not a second section.
  assert.equal(decisionDigest(`${BODY}\n\`\`\`\n## Decision\n\`\`\`\n`).problem, undefined);
});

test('an empty section normalises to no text, and the digest is of UTF-8 bytes', () => {
  assert.equal(normaliseSection('\n \n\t\n'), '');
  assert.equal(digestOf(''), 'sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  // "é" as one code point is two UTF-8 bytes; no Unicode normalisation is applied.
  assert.notEqual(digestOf('caf\u00e9\n'), digestOf('cafe\u0301\n'));
  assert.equal(digestOf('caf\u00e9\n'), 'sha256:7b49b9e063bd91a4f9252b413261f5557b9c570aa61516989499f64a62dbcdd6');
});

test('a heading that reads as "Decision" besides the literal one is a second Decision section', () => {
  const spoofs = {
    'lower case': '## decision',
    'upper case': '## DECISION',
    'a colon': '## Decision:',
    'a no-break space': '## Decision\u00a0',
    'a zero-width space': '## Decision\u200b',
    'a zero-width space inside': '## Deci\u200bsion',
    'full-width letters': '## \uff24ecision',
    'a setext underline of "-"': 'Decision\n--------',
    'a setext underline of "="': 'decision.\n===',
    'U+2028 before the heading': '## Notes\u2028## Decision',
    'U+2029 before the heading': 'Notes.\u2029## Decision',
  };
  for (const [name, heading] of Object.entries(spoofs)) {
    for (const body of [BODY.replace('## Evidence', `${heading}\n\nKeep them for 365 days.\n\n## Evidence`), `${BODY}\n${heading}\n\nKeep them for 365 days.\n`]) {
      assert.match(decisionDigest(body).problem ?? '', /has 2 "## Decision" sections, or headings that read as one/, name);
    }
  }
  // Headings that only contain the word, prose, and look-alikes in code are not Decision sections.
  for (const other of ['## Decisions', '## Decision record', 'The decision\nfollows.', '```\nDecision\n---\n```', '    ## Decision']) {
    assert.equal(decisionDigest(`${BODY}\n${other}\n`).digest !== undefined, true, other);
  }
});

test('U+2028 and U+2029 are line breaks in the Decision section', () => {
  assert.equal(decisionDigest(BODY.replace('them.  \n', 'them.\u2028')).digest, DIGEST);
  assert.equal(decisionDigest(BODY.replace('them.  \n', 'them.\u2029')).digest, DIGEST);
});

test('an empty Decision section has no digest', () => {
  for (const empty of ['', '\n\n', '   \n\t\n']) {
    assert.deepEqual(decisionDigest(`## Decision\n${empty}## Consequences\n\nText.\n`), { problem: 'has an empty "## Decision" section, so nothing was decided' });
  }
});
