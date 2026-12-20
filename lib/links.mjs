// Checks relative Markdown links (files and #fragments) so documents never point at nothing.
import fs from 'node:fs';
import path from 'node:path';
import { diagnostic } from './diagnostics.mjs';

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

/**
 * Check every relative link in the Markdown files under root. Returns diagnostics (see lib/records.mjs).
 * texts, when given, maps files to text already read, such as a loaded store's; files read here are added to it,
 * so each file is read at most once.
 */
export function checkLinks(root, { texts = new Map() } = {}) {
  const problems = [];
  const read = (file) => {
    if (!texts.has(file)) texts.set(file, fs.readFileSync(file, 'utf8'));
    return texts.get(file);
  };
  const anchorCache = new Map(), existsCache = new Map();
  const anchorsOf = (file) => {
    if (!anchorCache.has(file)) anchorCache.set(file, anchors(read(file)));
    return anchorCache.get(file);
  };
  const exists = (file) => {
    if (!existsCache.has(file)) existsCache.set(file, texts.has(file) || fs.existsSync(file));
    return existsCache.get(file);
  };
  const problem = (code, file, line, message) => problems.push(diagnostic(code, file, message, { line }));
  for (const file of markdownFiles(root)) {
    const text = read(file).replace(/```[\s\S]*?```/g, (m) => m.replace(/[^\n]/g, ' ')).replace(/`[^`\n]*`/g, (m) => ' '.repeat(m.length));
    for (const m of text.matchAll(/\[(?:[^\]\n]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
      const target = m[1];
      if (/^[a-z][a-z0-9+.-]*:/i.test(target)) continue; // http:, https:, mailto:
      if (target.startsWith('<')) continue; // a template placeholder such as <link to level 2>
      const line = text.slice(0, m.index).split('\n').length;
      const [rel, frag] = target.split('#');
      let decoded = '';
      try { decoded = rel ? decodeURI(rel) : ''; } catch { problem('link.malformed', file, line, `link target cannot be decoded: ${target}`); continue; }
      const dest = rel ? path.resolve(path.dirname(file), decoded) : file;
      if (!exists(dest)) { problem('link.missing', file, line, `link target not found: ${target}`); continue; }
      if (frag && dest.endsWith('.md') && !anchorsOf(dest).has(frag.toLowerCase()))
        problem('link.anchor', file, line, `no heading for #${frag} in ${path.relative(root, dest) || path.basename(dest)}`);
    }
  }
  return problems;
}
