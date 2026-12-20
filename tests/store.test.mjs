// Every Markdown file under crap/ is either read as a record or reported.
import { test } from 'node:test';
import assert from 'node:assert/strict';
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
