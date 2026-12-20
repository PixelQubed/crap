// Checks relative Markdown links (files and #fragments) so documents never point at nothing.
import fs from 'node:fs';
import path from 'node:path';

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

export function checkLinks(root) {
  const problems = [];
  const cache = new Map();
  const anchorsOf = (file) => {
    if (!cache.has(file)) cache.set(file, anchors(fs.readFileSync(file, 'utf8')));
    return cache.get(file);
  };
  for (const file of markdownFiles(root)) {
    const text = fs.readFileSync(file, 'utf8').replace(/```[\s\S]*?```/g, (m) => m.replace(/[^\n]/g, ' ')).replace(/`[^`\n]*`/g, (m) => ' '.repeat(m.length));
    for (const m of text.matchAll(/\[(?:[^\]\n]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
      const target = m[1];
      if (/^[a-z][a-z0-9+.-]*:/i.test(target)) continue; // http:, https:, mailto:
      if (target.startsWith('<')) continue; // a template placeholder such as <link to level 2>
      const line = text.slice(0, m.index).split('\n').length;
      const [rel, frag] = target.split('#');
      const dest = rel ? path.resolve(path.dirname(file), decodeURI(rel)) : file;
      if (!fs.existsSync(dest)) { problems.push({ file, line, message: `link target not found: ${target}` }); continue; }
      if (frag && dest.endsWith('.md') && !anchorsOf(dest).has(frag.toLowerCase()))
        problems.push({ file, line, message: `no heading for #${frag} in ${path.relative(root, dest) || path.basename(dest)}` });
    }
  }
  return problems;
}
