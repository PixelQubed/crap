// Characters that must not reach a record from the command line, and that are escaped when a record is printed.
//
// C0 controls (CR, LF, TAB and NUL among them), DEL, C1 controls, the Unicode line and paragraph
// separators, and the bidirectional embedding, override and isolate controls. A line break would end a
// front-matter line early and could add a field; the others can disguise what a terminal shows.
const UNSAFE = '\\u0000-\\u001f\\u007f-\\u009f\\u2028\\u2029\\u202a-\\u202e\\u2066-\\u2069';
const unsafeChar = new RegExp(`[${UNSAFE}]`, 'u');
const unsafeChars = new RegExp(`[${UNSAFE}]`, 'gu');

/** The shortest and longest title, in code points, as in schemas/record.schema.json. */
export const TITLE_LENGTH = { min: 3, max: 120 };

/** Length in Unicode code points, as JSON Schema counts string length. */
export const codePoints = (s) => [...s].length;

/** Escape unsafe characters visibly, as \u202e, for human output. Other text is unchanged. */
export const escapeUnsafe = (s) => String(s).replace(unsafeChars, (c) => `\\u${c.codePointAt(0).toString(16).padStart(4, '0')}`);

/** Why a title cannot be used, or null when it can. */
export function titleProblem(title) {
  if (typeof title !== 'string' || title.trim() === '') return 'the title is empty';
  if (!title.isWellFormed()) return 'the title is not valid Unicode text';
  const bad = unsafeChar.exec(title);
  if (bad) return `the title contains a control character (${escapeUnsafe(bad[0])}); use a title on one line of plain text`;
  const n = codePoints(title);
  if (n < TITLE_LENGTH.min || n > TITLE_LENGTH.max) return `the title is ${n} character${n === 1 ? '' : 's'} long; it must be ${TITLE_LENGTH.min} to ${TITLE_LENGTH.max}`;
  return null;
}
