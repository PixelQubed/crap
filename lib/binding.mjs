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

/** The text of a level-2 heading line, or null when the line is not one. */
function heading2(line) {
  const m = HEADING_2.exec(line);
  if (!m) return null;
  return (m[1] ?? '').replace(/[ \t]+$/, '').replace(/(^|[ \t]+)#+$/, '').replace(/[ \t]+$/, '');
}

/**
 * Each line of a body with whether it is outside a code fence and, when it is a level-2 heading outside a fence, its
 * text. Line endings are normalised first: CRLF and a lone CR become LF.
 */
function bodyLines(body) {
  const lines = String(body).replace(/\r\n?/g, '\n').split('\n');
  let fence = null;
  return lines.map((line) => {
    if (fence) {
      const c = FENCE_CLOSE.exec(line);
      if (c && c[1][0] === fence.char && c[1].length >= fence.length) fence = null;
      return { line, heading: null };
    }
    const o = FENCE_OPEN.exec(line);
    if (o && !(o[1][0] === '`' && o[2].includes('`'))) {
      fence = { char: o[1][0], length: o[1].length };
      return { line, heading: null };
    }
    return { line, heading: heading2(line) };
  });
}

/**
 * The Decision section of a decision record's body: { text } with the lines between the "## Decision" heading and the
 * next level-2 heading outside a code fence, or { problem } when the body has no such heading or more than one.
 */
export function decisionSection(body) {
  const lines = bodyLines(body);
  const at = lines.flatMap((l, i) => (l.heading === 'Decision' ? [i] : []));
  if (at.length === 0) return { problem: 'has no "## Decision" section' };
  if (at.length > 1) return { problem: `has ${at.length} "## Decision" sections, so what was decided is not clear` };
  const rest = lines.slice(at[0] + 1);
  const end = rest.findIndex((l) => l.heading !== null);
  return { text: rest.slice(0, end < 0 ? undefined : end).map((l) => l.line).join('\n') };
}

/**
 * Normalise the text of a Decision section: CRLF and lone CR become LF, spaces and tabs at the end of each line are
 * removed, blank lines at the start and the end are dropped, and the text ends with exactly one LF. A section with no
 * text normalises to the empty string.
 */
export function normaliseSection(text) {
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/[ \t]+$/, ''));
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
