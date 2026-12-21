// crap/config.json states the store's format, and every command refuses a store newer than it reads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_CONFIG, FORMAT, loadConfig } from '../lib/records.mjs';
import { makeStore, runCrap, removeTmp, tmpProject } from './helpers.mjs';

const config = (extra) => ({ ...DEFAULT_CONFIG, ...extra });
const COMMANDS = [['check'], ['check', '--all'], ['list'], ['inspect', 'EV-0001'], ['new', 'piss', 'A proposal']];
/** Every file under a folder, relative to it. */
const filesUnder = (dir) => fs.readdirSync(dir, { recursive: true }).sort();

test('this tool reads format 1', () => {
  assert.equal(FORMAT, 1);
});

test('a store of a newer format stops check, list, inspect and new with config.format and exit 2, and new writes nothing', () => {
  const store = makeStore({ config: config({ format: 2 }), records: [{ type: 'evidence' }] });
  try {
    const before = filesUnder(store.crapDir);
    for (const command of COMMANDS) {
      const human = runCrap(command, { cwd: store.root });
      assert.equal(human.status, 2, `${command.join(' ')}: ${human.stdout}${human.stderr}`);
      assert.equal(human.stdout, '');
      assert.match(human.stderr, /^crap: crap[\\/]config\.json: this store uses format 2; upgrade CRAP to read it\n$/);
      const json = runCrap([...command, '--json'], { cwd: store.root });
      assert.equal(json.status, 2);
      assert.deepEqual(JSON.parse(json.stdout).error, { code: 'config.format', file: 'crap/config.json', message: 'this store uses format 2; upgrade CRAP to read it' });
    }
    assert.deepEqual(filesUnder(store.crapDir), before, 'nothing written');
  } finally { store.cleanup(); }
});

test('the format is read before the other keys, which a newer format may define differently', () => {
  const store = makeStore({ config: { format: 3, classifications: 'a newer shape', public: 'maybe' } });
  try {
    const r = runCrap(['check', '--json'], { cwd: store.root });
    assert.equal(r.status, 2);
    assert.equal(JSON.parse(r.stdout).error.code, 'config.format');
  } finally { store.cleanup(); }
});

test('check --all stops with config.format when a nested store is of a newer format', () => {
  const store = makeStore({
    records: [{ type: 'evidence' }],
    files: { 'packages/a/crap/config.json': JSON.stringify(config({ format: 2 })) },
  });
  try {
    const plain = runCrap(['check'], { cwd: store.root });
    assert.equal(plain.status, 0, plain.stdout);
    assert.match(plain.stdout, /\[store\.nested\]/);
    const all = runCrap(['check', '--all', '--json'], { cwd: store.root });
    assert.equal(all.status, 2, all.stdout);
    assert.deepEqual(JSON.parse(all.stdout).error, { code: 'config.format', file: 'packages/a/crap/config.json', message: 'this store uses format 2; upgrade CRAP to read it' });
  } finally { store.cleanup(); }
});

test('format 1 and a store without a format both work', () => {
  for (const [name, cfg] of [['format 1', config({ format: 1 })], ['no format', config({})], ['format 0', config({ format: 0 })]]) {
    const store = makeStore({ config: cfg, records: [{ type: 'evidence' }] });
    try {
      for (const command of [['check', '--strict'], ['list'], ['inspect', 'EV-0001'], ['new', 'piss', 'A proposal']]) {
        const r = runCrap(command, { cwd: store.root });
        assert.equal(r.status, 0, `${name}, ${command.join(' ')}: ${r.stdout}${r.stderr}`);
      }
      assert.equal(loadConfig(store.crapDir).format, cfg.format ?? 0);
    } finally { store.cleanup(); }
  }
});

test('a store without config.json, named on the command line, is format 0', () => {
  const store = makeStore({ config: null, records: [{ type: 'evidence' }] });
  try {
    assert.equal(loadConfig(store.crapDir).format, 0);
    assert.equal(runCrap(['check', store.crapDir]).status, 0);
  } finally { store.cleanup(); }
});

test('a format that is not a whole number of 0 or more is config.invalid', () => {
  for (const format of [-1, '1', 1.5, null, true, [1], { n: 1 }]) {
    const store = makeStore({ config: config({ format }) });
    try {
      for (const command of [['check'], ['new', 'piss', 'A proposal']]) {
        const r = runCrap([...command, '--json'], { cwd: store.root });
        assert.equal(r.status, 2, `${JSON.stringify(format)} ${command[0]}`);
        const { error } = JSON.parse(r.stdout);
        assert.equal(error.code, 'config.invalid', JSON.stringify(format));
        assert.match(error.message, /^format must be a whole number, 0 or more$/);
      }
    } finally { store.cleanup(); }
  }
});

test('init writes "format": 1', () => {
  const root = tmpProject('crap-format-');
  try {
    assert.equal(runCrap(['init'], { cwd: root }).status, 0);
    const text = fs.readFileSync(path.join(root, 'crap', 'config.json'), 'utf8');
    assert.match(text, /^\{\n {2}"format": 1,\n/);
    assert.equal(JSON.parse(text).format, 1);
  } finally { removeTmp(root); }
});

test('this repository and the example project state format 1', () => {
  for (const dir of ['crap', 'examples/hypothetical-project/crap']) assert.equal(loadConfig(path.resolve(import.meta.dirname, '..', dir)).format, 1, dir);
});
