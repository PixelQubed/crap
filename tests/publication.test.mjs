// Guards that keep the repository safe and consistent to publish.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { packageRoot } from '../lib/records.mjs';

const SKIP = new Set(['.git', 'node_modules', 'LICENSES']);
function textFiles(dir = packageRoot, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) textFiles(p, out);
    else if (/\.(md|mjs|js|json|txt|yml)$/.test(e.name) || ['LICENSE', '.gitignore', '.gitattributes'].includes(e.name)) out.push(p);
  }
  return out;
}
const rel = (p) => path.relative(packageRoot, p);
const crap = (...args) => spawnSync(process.execPath, [path.join(packageRoot, 'bin/crap.mjs'), ...args], { encoding: 'utf8' });

test('no machine paths or email addresses in published files', () => {
  const found = [];
  for (const f of textFiles()) {
    const lines = fs.readFileSync(f, 'utf8').split('\n');
    lines.forEach((l, i) => {
      if (/\b[A-Za-z]:[\\/](Users|Git|AI)\b|\/home\/[a-z]|\/Users\/[A-Za-z]/.test(l)) found.push(`${rel(f)}:${i + 1} machine path`);
      if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}/.test(l)) found.push(`${rel(f)}:${i + 1} email address`);
    });
  }
  assert.deepEqual(found, []);
});

test('licence files are present, referenced, and the Creative Commons texts are complete', () => {
  for (const f of ['LICENSE', 'LICENSE-DOCS.md', 'LICENSE-TEMPLATES.md', 'LICENSES/CC-BY-4.0.txt', 'LICENSES/CC0-1.0.txt'])
    assert.ok(fs.existsSync(path.join(packageRoot, f)), `${f} missing`);
  const by = fs.readFileSync(path.join(packageRoot, 'LICENSES/CC-BY-4.0.txt'), 'utf8');
  assert.match(by, /Creative Commons Attribution 4\.0 International Public License/);
  assert.match(by, /Section 8 -- Interpretation\./);
  const zero = fs.readFileSync(path.join(packageRoot, 'LICENSES/CC0-1.0.txt'), 'utf8');
  assert.match(zero, /CC0 1\.0 Universal/);
  assert.match(zero, /4\. Limitations and Disclaimers\./);
  const pkg = JSON.parse(fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf8'));
  assert.equal(pkg.license, 'MIT AND CC-BY-4.0 AND CC0-1.0');
  assert.match(fs.readFileSync(path.join(packageRoot, 'LICENSE'), 'utf8'), /^MIT License\n\nCopyright \(c\) 2026 PixelQubed\n/);
});

test('text files use LF line endings and have no trailing whitespace', () => {
  const found = [];
  for (const f of textFiles()) {
    const t = fs.readFileSync(f, 'utf8');
    if (t.includes('\r\n')) found.push(`${rel(f)} CRLF`);
    t.split('\n').forEach((l, i) => { if (/[ \t]+$/.test(l)) found.push(`${rel(f)}:${i + 1} trailing whitespace`); });
    if (t.length && !t.endsWith('\n')) found.push(`${rel(f)} no final newline`);
  }
  assert.deepEqual(found, []);
});

test('the command exits 0 when clean, 1 on problems and 2 when it cannot run', () => {
  assert.equal(crap('check').status, 0);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'crap-exit-'));
  assert.equal(crap('check', root).status, 2, 'missing crap/ folder');
  assert.equal(crap('frobnicate').status, 2, 'unknown command');
  assert.equal(crap('new', 'nonsense', 'x', root).status, 2, 'unknown record type');
  assert.equal(crap('new', 'crap', 'A decision', root).status, 2, 'no store: new creates none');
  assert.equal(crap('init', root).status, 0);
  const created = crap('new', 'crap', 'A decision', root);
  assert.equal(created.status, 0, created.stderr);
  const file = path.resolve(created.stdout.trim());
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('status: proposed', 'status: accepted'));
  const r = crap('check', root, '--json');
  assert.equal(r.status, 1);
  assert.equal(JSON.parse(r.stdout).problems.length, 1);
});

test('funding is configured for Ko-fi and the tool never mentions it', () => {
  const funding = fs.readFileSync(path.join(packageRoot, '.github/FUNDING.yml'), 'utf8');
  assert.equal(funding, 'ko_fi: pixelqubed\n');
  const readme = fs.readFileSync(path.join(packageRoot, 'README.md'), 'utf8');
  assert.match(readme, /\]\(https:\/\/ko-fi\.com\/pixelqubed\)/);
  const found = [];
  for (const dir of ['bin', 'lib'])
    for (const f of fs.readdirSync(path.join(packageRoot, dir)))
      if (/ko-?fi|donat|sponsor|fund|brew|coffee/i.test(fs.readFileSync(path.join(packageRoot, dir, f), 'utf8'))) found.push(`${dir}/${f}`);
  assert.deepEqual(found, []);
});

test('links to the project use the lower-case public repository, and the badge links to it', () => {
  const found = [];
  for (const f of textFiles())
    fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => {
      for (const m of l.matchAll(/github\.com\/PixelQubed\/([A-Za-z0-9_.-]+)/g))
        if (m[1].toLowerCase() === 'crap' && m[1] !== 'crap') found.push(`${rel(f)}:${i + 1} ${m[0]}`);
    });
  assert.deepEqual(found, []);
  const readme = fs.readFileSync(path.join(packageRoot, 'README.md'), 'utf8');
  assert.match(readme, /\[!\[This project gives a CRAP\]\([^)]+\)\]\(https:\/\/github\.com\/PixelQubed\/crap\)/);
});
