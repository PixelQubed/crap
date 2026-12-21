// "crap init" creates a store explicitly, and refuses to create one inside another by accident.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_CONFIG, packageRoot } from '../lib/records.mjs';
import { runCrap, removeTmp } from './helpers.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'crap-init-'));
const names = (dir) => fs.readdirSync(dir).sort();

test('init creates config.json, README.md and the five type folders, and prints the path', () => {
  const root = tmp();
  try {
    const r = runCrap(['init'], { cwd: root });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, 'crap\n');
    assert.deepEqual(names(path.join(root, 'crap')), ['README.md', 'config.json', 'decisions', 'evidence', 'piss', 'sigh', 'snitch']);
    const config = fs.readFileSync(path.join(root, 'crap', 'config.json'), 'utf8');
    const { classifications, publishable } = DEFAULT_CONFIG;
    assert.deepEqual(JSON.parse(config), { classifications, publishable });
    // Written like this repository's own config.json, which init's output must be able to replace line for line.
    const own = fs.readFileSync(path.join(packageRoot, 'crap', 'config.json'), 'utf8');
    assert.equal(config.split('\n').slice(0, 2).join('\n'), own.split('\n').slice(0, 2).join('\n'));
    const strict = runCrap(['check', '--links', '--strict'], { cwd: root });
    assert.equal(strict.status, 0, strict.stdout);
    assert.match(strict.stdout, /0 records, no problems, all links resolve/);
    // Everything it wrote is plain text with LF line endings and no trailing white space.
    for (const f of ['config.json', 'README.md']) {
      const text = fs.readFileSync(path.join(root, 'crap', f), 'utf8');
      assert.doesNotMatch(text, /\r|[ \t]\n/, f);
      assert.ok(text.endsWith('\n'), f);
    }
  } finally { removeTmp(root); }
});

test('init takes a project argument, and creates it if it does not exist', () => {
  const root = tmp();
  try {
    const r = runCrap(['init', 'new-project'], { cwd: root });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim().split(path.sep).join('/'), 'new-project/crap');
    assert.ok(fs.existsSync(path.join(root, 'new-project', 'crap', 'config.json')));
  } finally { removeTmp(root); }
});

test('init --json names the store and what it created', () => {
  const root = tmp();
  try {
    const r = runCrap(['init', '--json'], { cwd: root });
    assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(r.stdout);
    assert.equal(out.store, 'crap');
    assert.deepEqual(out.created, ['config.json', 'README.md', 'decisions', 'piss', 'snitch', 'sigh', 'evidence'].map((n) => `crap/${n}`));
    const again = JSON.parse(runCrap(['init', '--json'], { cwd: root }).stdout);
    assert.equal(again.error.code, 'store.exists');
  } finally { removeTmp(root); }
});

test('a second init is refused, and changes nothing', () => {
  const root = tmp();
  try {
    assert.equal(runCrap(['init'], { cwd: root }).status, 0);
    fs.writeFileSync(path.join(root, 'crap', 'config.json'), '{ "publishable": [] }\n');
    for (const args of [['init'], ['init', '--nested'], ['init', '.'], ['init', 'crap']]) {
      const r = runCrap(args, { cwd: root });
      assert.equal(r.status, 2, args.join(' '));
      assert.match(r.stderr, /^crap: a store already exists at .*crap\n$/);
    }
    assert.equal(fs.readFileSync(path.join(root, 'crap', 'config.json'), 'utf8'), '{ "publishable": [] }\n');
  } finally { removeTmp(root); }
});

test('init inside an existing store is refused without --nested, and allowed with it', () => {
  const root = tmp();
  try {
    assert.equal(runCrap(['init'], { cwd: root }).status, 0);
    const pkg = path.join(root, 'packages', 'a');
    fs.mkdirSync(pkg, { recursive: true });
    const refused = runCrap(['init'], { cwd: pkg });
    assert.equal(refused.status, 2);
    assert.match(refused.stderr, /^crap: the store at .*crap already covers this folder; use --nested to create a separate store here\n$/);
    assert.equal(fs.existsSync(path.join(pkg, 'crap')), false);
    assert.equal(runCrap(['init', 'packages/a'], { cwd: root }).status, 2);

    const allowed = runCrap(['init', '--nested'], { cwd: pkg });
    assert.equal(allowed.status, 0, allowed.stderr);
    assert.ok(fs.existsSync(path.join(pkg, 'crap', 'config.json')));
    // From inside the package, its own store is now the nearest; the root's check reports it.
    assert.equal(runCrap(['new', 'piss', 'A package idea'], { cwd: pkg }).status, 0);
    assert.equal(fs.readdirSync(path.join(pkg, 'crap', 'piss')).length, 1);
    assert.equal(fs.readdirSync(path.join(root, 'crap', 'piss')).length, 0);
    const rootCheck = runCrap(['check'], { cwd: root });
    assert.equal(rootCheck.status, 0, rootCheck.stdout);
    assert.match(rootCheck.stdout, /\[store\.nested\]/);
    assert.equal(runCrap(['check', '--strict'], { cwd: root }).status, 1);
  } finally { removeTmp(root); }
});

test('init does not look above the repository root, and never overwrites a file', () => {
  const root = tmp(), other = tmp();
  try {
    assert.equal(runCrap(['init'], { cwd: root }).status, 0);
    const repo = path.join(root, 'repo');
    fs.mkdirSync(path.join(repo, '.git'), { recursive: true });
    assert.equal(runCrap(['init'], { cwd: repo }).status, 0, 'a store above the repository root does not cover it');

    const kept = path.join(other, 'kept');
    fs.mkdirSync(path.join(kept, 'crap'), { recursive: true });
    fs.writeFileSync(path.join(kept, 'crap', 'README.md'), 'My notes\n');
    assert.equal(runCrap(['init'], { cwd: kept }).status, 0);
    assert.equal(fs.readFileSync(path.join(kept, 'crap', 'README.md'), 'utf8'), 'My notes\n');

    const file = path.join(other, 'file');
    fs.mkdirSync(file);
    fs.writeFileSync(path.join(file, 'crap'), 'not a folder\n');
    const r = runCrap(['init'], { cwd: file });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /exists and is not a folder/);
  } finally { removeTmp(root); removeTmp(other); }
});

test('init rejects options it does not take', () => {
  const root = tmp();
  try {
    for (const args of [['init', '--links'], ['init', '--strict'], ['check', '--nested']]) {
      const r = runCrap(args, { cwd: root });
      assert.equal(r.status, 2, args.join(' '));
      assert.match(r.stderr, /unknown option/);
    }
    assert.deepEqual(names(root), []);
  } finally { removeTmp(root); }
});

test('--version and the version command print the version from package.json', () => {
  const { version } = JSON.parse(fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf8'));
  assert.equal(runCrap(['--version']).stdout, `${version}\n`);
  assert.equal(runCrap(['version']).stdout, `${version}\n`);
  assert.deepEqual(JSON.parse(runCrap(['version', '--json']).stdout), { version });
  const help = runCrap(['help']).stdout;
  assert.match(help, /crap init /);
  assert.match(help, /crap version /);
  assert.equal(runCrap(['check', '--version'], { cwd: os.tmpdir() }).status, 2);
});
