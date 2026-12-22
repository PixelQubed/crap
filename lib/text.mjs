// Characters that must not reach a record from the command line, and that are escaped when a record is printed.
import { relativeLinks } from './links.mjs';

// C0 controls (CR, LF, TAB and NUL among them), DEL, C1 controls, the Unicode line and paragraph
// separators, every format character (general category Cf): bidirectional controls and marks,
// zero-width spaces, the byte order mark, the soft hyphen and tag characters, and the non-characters
// U+FFFE and U+FFFF, which front matter cannot hold either. A line break would end a front-matter line
// early and could add a field; the others can hide or disguise what a terminal shows.
// The zero-width joiner (U+200D) is allowed, because emoji sequences need it.
const UNSAFE = '[\\u0000-\\u001f\\u007f-\\u009f\\u2028\\u2029\\ufffe\\uffff]|(?!\\u200d)\\p{Cf}';
const unsafeChar = new RegExp(UNSAFE, 'u');
const unsafeChars = new RegExp(UNSAFE, 'gu');
// The same characters apart from C0 controls, which JSON.stringify already escapes (and which lay out its output).
const rawInJson = /[\u007f-\u009f\u2028\u2029\ufffe\uffff]|(?!\u200d)\p{Cf}/gu;

/** The shortest and longest title, in code points, as in schemas/record.schema.json. */
export const TITLE_LENGTH = { min: 3, max: 120 };

/** Length in Unicode code points, as JSON Schema counts string length. */
export const codePoints = (s) => [...s].length;

const hex = (n) => n.toString(16).padStart(4, '0');

/** Escape unsafe characters visibly, as \u202e or \u{e0041}, for human output. Other text is unchanged. */
export const escapeUnsafe = (s) => String(s).replace(unsafeChars, (c) => {
  const n = c.codePointAt(0);
  return n > 0xffff ? `\\u{${n.toString(16)}}` : `\\u${hex(n)}`;
});

/**
 * Escape unsafe characters in JSON text as \uXXXX, which JSON.stringify leaves raw for U+2028, U+2029,
 * C1 and format characters. The text still parses to the same values: these characters occur only in strings.
 */
export const escapeJson = (json) => json.replace(rawInJson, (c) => [...Array(c.length).keys()].map((i) => `\\u${hex(c.charCodeAt(i))}`).join(''));

/** Why a title cannot be used, or null when it can. */
export function titleProblem(title) {
  if (typeof title !== 'string' || title.trim() === '') return 'the title is empty';
  if (!title.isWellFormed()) return 'the title is not valid Unicode text';
  const bad = unsafeChar.exec(title);
  if (bad) return `the title contains ${/[\ufffe\uffff]/.test(bad[0]) ? 'a non-character' : 'a control or invisible formatting character'} (${escapeUnsafe(bad[0])}); use a title on one line of plain text`;
  if (title !== title.trim()) return 'the title starts or ends with white space';
  const n = codePoints(title);
  if (n < TITLE_LENGTH.min || n > TITLE_LENGTH.max) return `the title is ${n} character${n === 1 ? '' : 's'} long; it must be ${TITLE_LENGTH.min} to ${TITLE_LENGTH.max}`;
  // The title is also the record's heading, where a link would be checked as a link in the record.
  for (const { target } of relativeLinks(title)) return `the title would put a link to "${target}" in the record's heading; leave the link out of the title`;
  return null;
}
