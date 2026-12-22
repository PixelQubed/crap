// Binding an approval to the text it approved: the normalised Decision section of a decision record, its digest,
// and the entries of a SIGH record's "decides:" list. docs/spec/sigh.md#binding-approval-to-a-decision defines them.
import { createHash } from 'node:crypto';

// A fence opens on a line with at most three spaces, then three or more backticks or tildes. It closes on a line with at
// most three spaces, then at least as many of the same character and nothing else but spaces and tabs. A backtick
// fence whose info string holds a backtick is not a fence. A fence that is never closed runs to the end of the body.
const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const FENCE_CLOSE = /^ {0,3}(`{3,}|~{3,})[ \t]*$/;
// A level-2 heading: at most three spaces and "##", then the end of the line or a space or tab. Its text has surrounding
// spaces and tabs removed, and any closing run of "#" after a space or tab.
const HEADING_2 = /^ {0,3}##(?:[ \t]+(.*))?$/;

// A setext heading's underline: at most three spaces, then a run of "=" or "-", then only spaces and tabs.
const SETEXT = /^ {0,3}(?:=+|-+)[ \t]*$/;
// Line breaks: CRLF, a lone CR, and the Unicode line and paragraph separators, which some readers also break lines at.
const LINE_BREAK = /\r\n?|[\u2028\u2029]/g;

/**
 * Heading text as a reader might take it: NFKC-normalised, case-folded, without format characters or no-break spaces,
 * trimmed, and without trailing punctuation. Used only to find headings that look like "Decision" but are not it.
 */
const looseHeading = (text) => text.normalize('NFKC').toLowerCase().normalize('NFKC').replace(/[\p{Cf}\u00a0]/gu, '').trim().replace(/\p{P}+$/u, '').trim();

/** The text of a level-2 heading line, or null when the line is not one. */
function heading2(line) {
  const m = HEADING_2.exec(line);
  if (!m) return null;
  return (m[1] ?? '').replace(/[ \t]+$/, '').replace(/(^|[ \t]+)#+$/, '').replace(/[ \t]+$/, '');
}

/**
 * Each line of a body as { line, heading, setext }: heading is the text of a level-2 heading outside a code fence, and
 * setext the text of a line outside a fence that a setext underline makes a heading; otherwise null. Line breaks are
 * normalised first: CRLF, a lone CR, U+2028 and U+2029 become LF.
 */
function bodyLines(body) {
  const lines = String(body).replace(LINE_BREAK, '\n').split('\n');
  let fence = null;
  const out = lines.map((line) => {
    if (fence) {
      const c = FENCE_CLOSE.exec(line);
      if (c && c[1][0] === fence.char && c[1].length >= fence.length) fence = null;
      return { line, heading: null, setext: null, code: true };
    }
    const o = FENCE_OPEN.exec(line);
    if (o && !(o[1][0] === '`' && o[2].includes('`'))) {
      fence = { char: o[1][0], length: o[1].length };
      return { line, heading: null, setext: null, code: true };
    }
    return { line, heading: heading2(line), setext: null, code: false };
  });
  for (let i = 1; i < out.length; i++) {
    const prev = out[i - 1];
    if (!out[i].code && SETEXT.test(out[i].line) && !prev.code && prev.heading === null && prev.line.trim() !== '' && !/^ {0,3}#/.test(prev.line))
      prev.setext = prev.line.trim();
  }
  return out;
}

/**
 * The texts of a body's level-2 headings outside code fences, as a Set. The section checks use it, so that a heading
 * shown in a code fence is not taken for a section.
 */
export const sectionHeadings = (body) => new Set(bodyLines(body).flatMap((l) => (l.heading === null ? [] : [l.heading])));

/**
 * The Decision section of a decision record's body: { text } with the lines between the "## Decision" heading and the
 * next level-2 heading outside a code fence, or { problem } when the body has no such heading, or has another heading
 * that a reader could take for it: a second "## Decision", or a level-2 or setext heading such as "## decision",
 * "## Decision:" or "Decision" with format characters or no-break spaces.
 */
export function decisionSection(body) {
  const lines = bodyLines(body);
  const at = lines.flatMap((l, i) => (l.heading === 'Decision' ? [i] : []));
  if (at.length === 0) return { problem: 'has no "## Decision" section' };
  const alike = lines.filter((l) => [l.heading, l.setext].some((t) => t !== null && looseHeading(t) === 'decision')).length;
  if (alike > 1) return { problem: `has ${alike} "## Decision" sections, or headings that read as one, so what was decided is not clear` };
  const rest = lines.slice(at[0] + 1);
  const end = rest.findIndex((l) => l.heading !== null);
  return { text: rest.slice(0, end < 0 ? undefined : end).map((l) => l.line).join('\n') };
}

/**
 * The lines between the first level-2 heading whose text is `name`, outside a code fence, and the next level-2 heading,
 * as text, or null when the body has no such heading. Unlike decisionSection(), it does not look for look-alike headings.
 */
export function sectionText(body, name) {
  const lines = bodyLines(body);
  const at = lines.findIndex((l) => l.heading === name);
  if (at < 0) return null;
  const rest = lines.slice(at + 1);
  const end = rest.findIndex((l) => l.heading !== null);
  return rest.slice(0, end < 0 ? undefined : end).map((l) => l.line).join('\n');
}

/**
 * Normalise the text of a Decision section: CRLF, a lone CR, U+2028 and U+2029 become LF, spaces and tabs at the end of each line are
 * removed, blank lines at the start and the end are dropped, and the text ends with exactly one LF. A section with no
 * text normalises to the empty string.
 */
export function normaliseSection(text) {
  const lines = String(text).replace(LINE_BREAK, '\n').split('\n').map((l) => l.replace(/[ \t]+$/, ''));
  let first = 0, last = lines.length;
  while (first < last && lines[first] === '') first++;
  while (last > first && lines[last - 1] === '') last--;
  return first === last ? '' : `${lines.slice(first, last).join('\n')}\n`;
}

/** The digest of a normalised text: "sha256:" and the lower-case hexadecimal SHA-256 of its UTF-8 bytes. */
export const digestOf = (normalised) => `sha256:${createHash('sha256').update(normalised, 'utf8').digest('hex')}`;

/** The digest of a decision record's body: { digest, normalised } or { problem }, as decisionSection() gives it. */
export function decisionDigest(body) {
  const section = decisionSection(body);
  if (section.problem) return section;
  const normalised = normaliseSection(section.text);
  if (normalised === '') return { problem: 'has an empty "## Decision" section, so nothing was decided' };
  return { digest: digestOf(normalised), normalised };
}

// The SIGH kinds that name decisions in "decides:". An acceptance or rejection also binds the text it decided, with a
// digest; the others name decisions by ID alone.
export const BINDING_KINDS = ['acceptance', 'rejection'];
export const NAMING_KINDS = ['decision', 'override', 'delegation'];

/** One "decides:" entry, "ID" or "ID@sha256:<hex>", as { id, digest }, where digest is null when there is none. */
export function decidesEntry(entry) {
  const s = String(entry);
  const at = s.indexOf('@');
  return at < 0 ? { id: s, digest: null } : { id: s.slice(0, at), digest: s.slice(at + 1) };
}

/** The entries of a record's "decides:" list. */
export const decidesOf = (data) => (Array.isArray(data?.decides) ? data.decides.filter((e) => typeof e === 'string' && e !== '').map(decidesEntry) : []);
