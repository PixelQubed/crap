// Every Markdown file under crap/ is either read as a record or reported.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeStore, runCrap } from './helpers.mjs';

const stray = ['crap/piss/lane-1/x.md', 'crap/decsions/x.md', 'crap/piss/PISS-0001-x.MD', 'crap/notes.md'];

for (const file of stray) {
  test(`${file} is reported as store.unrecognised, a warning that fails only with --strict`, () => {
    const store = makeStore({ records: [{ type: 'proposal' }], files: { [file]: '---\nid: PISS-0001\n---\n' } });
    try {
      const r = runCrap(['check'], { cwd: store.root });
      assert.equal(r.status, 0, r.stdout);
      assert.match(r.stdout, /warning: not read as a record: .*\[store\.unrecognised\]/);
      assert.match(r.stdout, /crap check: 0 errors, 1 warning in 1 records/);
      const json = JSON.parse(runCrap(['check', '--json'], { cwd: store.root }).stdout);
      assert.deepEqual(json.problems.map((p) => [p.code, p.severity, p.file]), [['store.unrecognised', 'warning', file]]);
      assert.equal(runCrap(['check', '--strict'], { cwd: store.root }).status, 1);
    } finally { store.cleanup(); }
  });
}

test('crap/README.md is not reported', () => {
  const store = makeStore({ records: [{ type: 'proposal' }], files: { 'crap/README.md': '# Records\n' } });
  try {
    const r = runCrap(['check', '--strict'], { cwd: store.root });
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /1 records, no problems/);
  } finally { store.cleanup(); }
});

test('README.md in the store root is exempt in any case, and .git and node_modules are not searched', () => {
  const store = makeStore({
    records: [{ type: 'proposal' }],
    files: { 'crap/readme.md': '# Records\n', 'crap/node_modules/pkg/README.md': '# A package\n', 'crap/.git/notes.md': 'x\n' },
  });
  try {
    const r = runCrap(['check', '--strict'], { cwd: store.root });
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /1 records, no problems/);
  } finally { store.cleanup(); }
});

test('a type folder spelt in another case is not reported where the file system ignores case', { skip: !['win32', 'darwin'].includes(process.platform) && 'the file system is case-sensitive here' }, () => {
  const store = makeStore({ records: [{ id: 'CRAP-0101', title: 'Use a cache' }, { id: 'EV-0101', refs: ['CRAP-0101'] }] });
  try {
    fs.renameSync(path.join(store.crapDir, 'decisions'), path.join(store.crapDir, 'Decisions'));
    const r = runCrap(['check', '--links', '--strict'], { cwd: store.root });
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /2 records, no problems/);
  } finally { store.cleanup(); }
});
