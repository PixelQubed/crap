// Finding the redaction markers of docs/spec/governance.md#redaction in Markdown, for the public-store check.
//
// A marker is an HTML comment whose whole content is "crap:redact" (opening) or "/crap:redact" (closing), in any case,
// with any white space around it. A marker shown in code, a closed fenced code block or an inline code span, is text.
// In a public store a missed marker publishes the text it marks, while a false report only costs a rewritten line, so
// wherever the Markdown is unclear the scan reports:
//   - a fence counts as code only when it is closed, and only when it starts a line with at most three spaces before it;
//   - a code span counts only within one line, and not on a line that may belong to an HTML block;
//   - a line that starts with "<" and a letter, "/", "!" or "?" is taken to start an HTML block, which runs to its end
//     condition and then to the next blank line; in it, backslash escapes and code spans do not apply;
//   - every other occurrence of the text "crap:redact" outside code, in a comment or not, is reported as a mention.
// The scan takes time linear in the length of the text, apart from a logarithmic factor.

/** The offset at which each line starts. */
function lineStarts(src) {
  const starts = [0];
  for (let i = src.indexOf('\n'); i >= 0; i = src.indexOf('\n', i + 1)) starts.push(i + 1);
  return starts;
}

/** The index of the last element of a sorted array that is at most `value`, or -1. */
function lastAtMost(sorted, value) {
  let lo = 0, hi = sorted.length - 1, found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] <= value) { found = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return found;
}

/** The index of the first element of a sorted array that is at least `value`, or the array's length. */
function firstAtLeast(sorted, value) {
  let lo = 0, hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] < value) lo = mid + 1; else hi = mid;
  }
  return lo;
}

const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const FENCE_CLOSE = /^ {0,3}(`{3,}|~{3,})[ \t]*$/;
const HTML_START = /^ {0,3}<[A-Za-z/!?]/;
// The end condition of the HTML blocks that have one in CommonMark; the others end at a blank line.
const HTML_END = [
  [/^ {0,3}<!--/, /-->/],
  [/^ {0,3}<\?/, /\?>/],
  [/^ {0,3}<!\[CDATA\[/, /\]\]>/],
  [/^ {0,3}<![A-Za-z]/, />/],
  [/^ {0,3}<(?:pre|script|style|textarea)(?:[\s>]|$)/i, /<\/(?:pre|script|style|textarea)>/i],
];

/** Each line's kind: 'fence' (inside a closed fenced code block, fences included), 'html' or 'text'. */
function lineKinds(lines) {
  const n = lines.length;
  const close = lines.map((l) => { const m = FENCE_CLOSE.exec(l); return m ? { char: m[1][0], length: m[1].length } : null; });
  // The longest closing fence of each character at or after each line, so that an unclosed fence is known at once.
  const longest = { '`': new Array(n + 1).fill(0), '~': new Array(n + 1).fill(0) };
  for (let i = n - 1; i >= 0; i--) for (const c of ['`', '~']) longest[c][i] = Math.max(longest[c][i + 1], close[i]?.char === c ? close[i].length : 0);
  const kind = new Array(n).fill('text');
  for (let i = 0; i < n;) {
    const open = FENCE_OPEN.exec(lines[i]);
    // A backtick fence's info string cannot contain a backtick; such a line is inline code, not a fence.
    if (open && !(open[1][0] === '`' && open[2].includes('`'))) {
      const c = open[1][0], length = open[1].length;
      if (longest[c][i + 1] < length) { i++; continue; } // unclosed: read as text
      let j = i + 1;
      while (!(close[j] && close[j].char === c && close[j].length >= length)) j++;
      for (let k = i; k <= j; k++) kind[k] = 'fence';
      i = j + 1;
      continue;
    }
    if (HTML_START.test(lines[i])) {
      const end = HTML_END.find(([start]) => start.test(lines[i]))?.[1];
      let j = i;
      if (end) while (j < n && !end.test(lines[j])) j++;
      while (j < n && lines[j].trim() !== '') j++;
      for (let k = i; k < j; k++) kind[k] = 'html';
      i = j;
      continue;
    }
    i++;
  }
  return kind;
}

// An HTML tag or an autolink, which a renderer reads before any code span that starts inside it, as in CommonMark.
const TAG = /<\/?[A-Za-z][A-Za-z0-9-]*(?:[ \t]+[A-Za-z_:][A-Za-z0-9_.:-]*(?:[ \t]*=[ \t]*(?:[^\s"'=<>`]+|'[^'\n]*'|"[^"\n]*"))?)*[ \t]*\/?>|<[A-Za-z][A-Za-z0-9+.-]{1,31}:[^\s<>]*>/y;
const MENTION = /crap:redact/gi;
const mentionsIn = (s) => s.matchAll(new RegExp(MENTION.source, MENTION.flags));

/** Whether a comment's content is a marker: null when it is not, otherwise whether it closes a block. */
function markerKind(content) {
  const c = content.trim().toLowerCase();
  if (c === 'crap:redact') return false;
  if (c[0] === '/' && c.slice(1).trimStart() === 'crap:redact') return true;
  return null;
}

/**
 * Scan a Markdown text for redaction markers outside code. Returns
 *   { markers: [{ line, closing }], mentions: [{ line }] }
 * where markers are the HTML comments that are markers, in order, and mentions are the other occurrences of the text
 * "crap:redact", in any case, outside closed fences and one-line code spans. Lines count from 1.
 */
export function scanRedaction(text) {
  const raw = text.replace(/\r\n?/g, '\n');
  const lines = raw.split('\n');
  const kind = lineKinds(lines);
  // Fenced lines are blanked, so nothing in them is read; every offset stays where it was.
  const src = lines.map((l, i) => (kind[i] === 'fence' ? ' '.repeat(l.length) : l)).join('\n');
  const starts = lineStarts(src);
  const lineIndex = (offset) => lastAtMost(starts, offset);
  const lastClose = src.lastIndexOf('-->');
  const markers = [], markerAt = new Set(), spans = [];
  // The backtick runs of a line, by length, each a sorted list of offsets; built when the line is first needed.
  const runCache = new Map();
  const runsOf = (li) => {
    if (!runCache.has(li)) {
      const byLength = new Map(), end = li + 1 < starts.length ? starts[li + 1] - 1 : src.length;
      for (let p = starts[li]; p < end;) {
        if (src[p] !== '`') { p++; continue; }
        let q = p;
        while (q < end && src[q] === '`') q++;
        if (!byLength.has(q - p)) byLength.set(q - p, []);
        byLength.get(q - p).push(p);
        p = q;
      }
      runCache.set(li, byLength);
    }
    return runCache.get(li);
  };

  for (let i = 0; i < src.length;) {
    const c = src[i];
    if (c !== '<' && c !== '\\' && c !== '`') { i++; continue; }
    if (src.startsWith('<!--', i)) {
      // <!--> and <!---> are empty comments.
      if (src.startsWith('<!-->', i)) { i += 5; continue; }
      if (src.startsWith('<!--->', i)) { i += 6; continue; }
      const end = i + 4 > lastClose ? -1 : src.indexOf('-->', i + 4);
      if (end < 0) { i++; continue; }
      const closing = markerKind(src.slice(i + 4, end));
      if (closing !== null) {
        const at = i + 4 + src.slice(i + 4, end).search(/crap:redact/i);
        markers.push({ line: lineIndex(i) + 1, closing });
        markerAt.add(at);
      }
      i = end + 3;
      continue;
    }
    const li = lineIndex(i);
    if (kind[li] === 'html') { i++; continue; }
    if (c === '\\') { i += 2; continue; }
    if (c === '`') {
      let n = 1;
      while (src[i + n] === '`') n++;
      // The closing run: the next run of exactly n backticks on the same line.
      const runs = runsOf(li).get(n) ?? [];
      const k = firstAtLeast(runs, i + n);
      if (k < runs.length) { spans.push([i, runs[k] + n]); i = runs[k] + n; } else i += n;
      continue;
    }
    // c is "<": a tag on one line is skipped whole.
    TAG.lastIndex = i;
    const tag = TAG.exec(src);
    if (tag && !tag[0].includes('\n')) { i = TAG.lastIndex; continue; }
    i++;
  }

  const mentions = [];
  const spanStarts = spans.map(([s]) => s);
  for (const m of mentionsIn(src)) {
    if (markerAt.has(m.index)) continue;
    const k = lastAtMost(spanStarts, m.index);
    if (k >= 0 && m.index + m[0].length <= spans[k][1]) continue;
    mentions.push({ line: lineIndex(m.index) + 1 });
  }
  return { markers, mentions };
}

/** The markers alone: see scanRedaction(). */
export const redactionMarkers = (text) => scanRedaction(text).markers;
