// Finding the redaction markers of docs/spec/governance.md#redaction in a record's Markdown body.
//
// A marker is an HTML comment whose whole content is "crap:redact" (opening) or "/crap:redact" (closing), in any case,
// with any white space around it. A marker shown inside a fenced code block or an inline code span is text, not a marker.
// Where the Markdown is unclear the scan errs towards finding a marker: a fence is recognised only when it starts a line
// with at most three spaces before it, so a fence inside a block quote or an indented list item does not hide a marker.

const MARKER = /^\s*(\/?)\s*crap:redact\s*$/i;

/** The body with every fenced code block blanked out: each character but line feeds becomes a space. */
function blankFences(text) {
  const lines = text.split('\n');
  let fence = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (fence) {
      const close = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(line);
      if (close && close[1][0] === fence.char && close[1].length >= fence.length) fence = null;
      lines[i] = ' '.repeat(line.length);
      continue;
    }
    const open = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    // A backtick fence's info string cannot contain a backtick; such a line is inline code, not a fence.
    if (open && !(open[1][0] === '`' && open[2].includes('`'))) {
      fence = { char: open[1][0], length: open[1].length };
      lines[i] = ' '.repeat(line.length);
    }
  }
  // An unclosed fence runs to the end of the body, as in CommonMark.
  return lines.join('\n');
}

// An HTML tag or an autolink, which a renderer reads before any code span that starts inside it, as in CommonMark.
const TAG = /<\/?[A-Za-z][A-Za-z0-9-]*(?:\s+[A-Za-z_:][A-Za-z0-9_.:-]*(?:\s*=\s*(?:[^\s"'=<>`]+|'[^']*'|"[^"]*"))?)*\s*\/?>|<[A-Za-z][A-Za-z0-9+.-]{1,31}:[^\s<>]*>/y;

/**
 * Each redaction marker in a Markdown text, outside code, in order, as { line, closing }, where line counts from 1.
 * HTML comments, HTML tags, code spans and backslash escapes are read from left to right, as a renderer reads them:
 * a backtick inside a comment or a tag does not start a code span, and an escaped "<" or backtick is a literal character.
 * A code span ends at a backtick run of the same length on the same line. CommonMark lets a span continue onto the next
 * line of a paragraph, but whether the next line belongs to the paragraph depends on the whole block structure, so a span
 * is read within one line, and a marker in a span that crosses lines is reported.
 */
export function redactionMarkers(text) {
  const src = blankFences(text.replace(/\r\n?/g, '\n'));
  const out = [];
  const lineAt = (index) => src.slice(0, index).split('\n').length;
  for (let i = 0; i < src.length;) {
    const c = src[i];
    if (c === '\\') { i += 2; continue; }
    if (c === '`') {
      let n = 1;
      while (src[i + n] === '`') n++;
      const lineEnd = src.indexOf('\n', i + n);
      const limit = lineEnd < 0 ? src.length : lineEnd;
      // The closing run: exactly n backticks, neither more nor fewer, before the end of the line.
      let close = -1;
      for (let j = i + n; j < limit;) {
        if (src[j] !== '`') { j++; continue; }
        let k = j;
        while (src[k] === '`') k++;
        if (k - j === n) { close = j; break; }
        j = k;
      }
      i = close < 0 ? i + n : close + n;
      continue;
    }
    if (c === '<') {
      if (src.startsWith('<!--', i)) {
        const end = src.indexOf('-->', i + 4);
        if (end < 0) break;
        const m = MARKER.exec(src.slice(i + 4, end));
        if (m) out.push({ line: lineAt(i), closing: m[1] === '/' });
        i = end + 3;
        continue;
      }
      // A tag over more than one line is not taken as one: a blank line, or a block that starts on the next line, would end it.
      TAG.lastIndex = i;
      const tag = TAG.exec(src);
      if (tag && !tag[0].includes('\n')) { i = TAG.lastIndex; continue; }
    }
    i++;
  }
  return out;
}
