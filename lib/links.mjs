// Checks relative Markdown links (files and #fragments) so documents never point at nothing.
import fs from 'node:fs';
import path from 'node:path';
import { diagnostic, unreadable, pathKey } from './diagnostics.mjs';

const SKIP = new Set(['.git', 'node_modules']);

export function markdownFiles(root) {
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (SKIP.has(e.name)) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.md')) out.push(p);
    }
  };
  walk(root);
  return out.sort();
}

/** GitHub-style heading anchors. */
export function anchors(text) {
  const seen = new Map(), out = new Set();
  const body = text.replace(/```[\s\S]*?```/g, '');
  for (const m of body.matchAll(/^#{1,6}\s+(.+?)\s*#*\s*$/gm)) {
    let slug = m[1].toLowerCase().replace(/`/g, '').replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-');
    const n = seen.get(slug) ?? 0;
    seen.set(slug, n + 1);
    out.add(n ? `${slug}-${n}` : slug);
  }
  return out;
}

/** Each relative link in a Markdown text, outside code, as { target, line }. Web links and <placeholders> are left out. */
export function* relativeLinks(raw) {
  const text = raw.replace(/```[\s\S]*?```/g, (m) => m.replace(/[^\n]/g, ' ')).replace(/`[^`\n]*`/g, (m) => ' '.repeat(m.length));
  for (const m of text.matchAll(/\[(?:[^\]\n]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    const target = m[1];
    if (/^[a-z][a-z0-9+.-]*:/i.test(target)) continue; // http:, https:, mailto:
    if (target.startsWith('<')) continue; // a template placeholder such as <link to level 2>
    yield { target, line: text.slice(0, m.index).split('\n').length };
  }
}

/**
 * Check every relative link in the Markdown files under root. Returns diagnostics (see lib/records.mjs).
 * texts, when given, maps files (by pathKey) to text already read, such as a loaded store's; files read here are added to it,
 * so each file is read at most once. A file mapped to null could not be read and has already been reported.
 */
export function checkLinks(root, { texts = new Map() } = {}) {
  const problems = [];
  // The text of a file, or null when it cannot be read. Each unreadable file is reported once.
  const read = (file) => {
    const key = pathKey(file);
    if (!texts.has(key)) {
      try {
        texts.set(key, fs.readFileSync(file, 'utf8'));
      } catch (e) {
        texts.set(key, null);
        problems.push(diagnostic('file.unreadable', file, unreadable(e)));
      }
    }
    return texts.get(key);
  };
  const anchorCache = new Map(), existsCache = new Map();
  const anchorsOf = (file) => {
    if (!anchorCache.has(file)) { const text = read(file); anchorCache.set(file, text === null ? null : anchors(text)); }
    return anchorCache.get(file);
  };
  const exists = (file) => {
    if (!existsCache.has(file)) existsCache.set(file, typeof texts.get(pathKey(file)) === 'string' || fs.existsSync(file));
    return existsCache.get(file);
  };
  const problem = (code, file, line, message) => problems.push(diagnostic(code, file, message, { line }));
  for (const file of markdownFiles(root)) {
    const raw = read(file);
    if (raw === null) continue;
    for (const { target, line } of relativeLinks(raw)) {
      const [rel, frag] = target.split('#');
      let decoded = '';
      try { decoded = rel ? decodeURI(rel) : ''; } catch { problem('link.malformed', file, line, `link target cannot be decoded: ${target}`); continue; }
      const dest = rel ? path.resolve(path.dirname(file), decoded) : file;
      if (!exists(dest)) { problem('link.missing', file, line, `link target not found: ${target}`); continue; }
      // A target that cannot be read is reported as unreadable, not as a missing heading.
      if (frag && dest.endsWith('.md') && anchorsOf(dest) && !anchorsOf(dest).has(frag.toLowerCase()))
        problem('link.anchor', file, line, `no heading for #${frag} in ${path.relative(root, dest) || path.basename(dest)}`);
    }
  }
  return problems;
}
