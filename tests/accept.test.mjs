// "crap accept" prints the "decides:" entry for a decision's current Decision section. It never writes a file: the
// command reads the store through loadStore, and lib/accept.mjs and everything it imports call nothing that writes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { checkRecords, loadStore, decisionDigest, packageRoot } from '../lib/records.mjs';
import { makeStore, runCrap, writeRecord } from './helpers.mjs';

const RETENTION = 'Keep audit logs for 7 days, then delete them.';
const records = [{ id: 'CRAP-0101', title: 'Set the log retention', sections: { Decision: RETENTION } }, { id: 'PISS-0101' }];

/** Every file and folder under `root`, with each file's content and modification time. */
function snapshot(root) {
  const out = {};
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const p = path.join(dir, e.name), rel = path.relative(root, p).split(path.sep).join('/');
      const st = fs.statSync(p);
      if (e.isDirectory()) { out[`${rel}/`] = st.mtimeMs; walk(p); } else out[rel] = [fs.readFileSync(p, 'base64'), st.mtimeMs];
    }
  };
  walk(root);
  return out;
}

test('the printed entry carries the digest the check computes, and an acceptance that uses it passes', () => {
  const store = makeStore({ records, config: { format: 1 } });
  try {
    const r = runCrap(['accept', 'CRAP-0101', store.root]);
    assert.equal(r.status, 0, r.stderr);
    const { digest } = decisionDigest(loadStore(store.crapDir).byId.get('CRAP-0101').body);
    assert.equal(r.stdout, `decides: [CRAP-0101@${digest}]\n`);
    assert.match(r.stderr, /the SIGH acceptance, rejection or review that quotes the human's own words\. crap accept writes nothing and accepts nothing\./);
    // The human's own record, written by hand with the printed line, binds the decision.
    writeRecord(store.crapDir, { id: 'SIGH-0101', kind: 'acceptance', decides: [`CRAP-0101@${digest}`] });
    writeRecord(store.crapDir, { ...records[0], status: 'accepted', authority: 'SIGH-0101' });
    assert.deepEqual(checkRecords(store.crapDir).problems, []);
    // Found from a subfolder, like the other commands.
    fs.mkdirSync(path.join(store.root, 'docs'));
    assert.equal(runCrap(['accept', 'CRAP-0101'], { cwd: path.join(store.root, 'docs') }).stdout, r.stdout);
  } finally { store.cleanup(); }
});

test('it writes nothing: the store is the same before and after', () => {
  const store = makeStore({ records });
  try {
    const before = snapshot(store.root);
    for (const args of [['accept', 'CRAP-0101', store.root], ['accept', 'CRAP-0101', store.root, '--json'], ['accept', 'PISS-0101', store.root], ['accept', 'CRAP-0404', store.root]]) runCrap(args);
    assert.deepEqual(snapshot(store.root), before);
  } finally { store.cleanup(); }
});

test('--json prints the ID, the digest, the entry and the line', () => {
  const store = makeStore({ records });
  try {
    const r = runCrap(['accept', 'CRAP-0101', store.root, '--json']);
    assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(r.stdout);
    assert.deepEqual(Object.keys(out), ['id', 'digest', 'decides', 'line', 'note']);
    assert.equal(out.id, 'CRAP-0101');
    assert.match(out.digest, /^sha256:[0-9a-f]{64}$/);
    assert.equal(out.decides, `CRAP-0101@${out.digest}`);
    assert.equal(out.line, `decides: [${out.decides}]`);
    assert.equal(r.stderr, '');
  } finally { store.cleanup(); }
});

test('a record that is not a decision, a missing record and a decision without one Decision section stop with exit 2', () => {
  const store = makeStore({ records: [...records, { id: 'CRAP-0102', body: '# CRAP-0102\n\n## Problem\n\nText.\n' }, { id: 'CRAP-0103', sections: { Decision: '' } }] });
  try {
    for (const [id, message] of [['PISS-0101', /PISS-0101 is not a decision/], ['CRAP-0404', /no record CRAP-0404/], ['CRAP-0102', /CRAP-0102 has no "## Decision" section/], ['CRAP-0103', /CRAP-0103 has an empty "## Decision" section/]]) {
      const r = runCrap(['accept', id, store.root]);
      assert.equal(r.status, 2, id);
      assert.equal(r.stdout, '');
      assert.match(r.stderr, message);
      assert.equal(JSON.parse(runCrap(['accept', id, store.root, '--json']).stdout).error.code, 'usage');
    }
    assert.equal(runCrap(['accept']).status, 2);
  } finally { store.cleanup(); }
});

test('lib/accept.mjs and the loader it is given, and every module they import, call nothing that writes', () => {
  // Function names that write, delete or move files, and modules that can, matched in the source of each module reached.
  const WRITES = /\b(?:writeFile|writeFileSync|appendFile|appendFileSync|write|writeSync|mkdir|mkdirSync|mkdtemp|mkdtempSync|rename|renameSync|link|linkSync|symlink|symlinkSync|unlink|unlinkSync|rm|rmSync|rmdir|rmdirSync|copyFile|copyFileSync|cp|cpSync|truncate|truncateSync|open|openSync|createWriteStream|utimes|utimesSync|chmod|chmodSync)\s*\(/;
  const MODULES = /from\s+'(node:fs\/promises|node:child_process|node:worker_threads|fs\/promises|child_process)'/;
  const seen = new Set();
  // The pattern finds the writes of the module that does write.
  assert.match(fs.readFileSync(path.join(packageRoot, 'lib/writer.mjs'), 'utf8'), WRITES);
  const queue = [path.join(packageRoot, 'lib/accept.mjs'), path.join(packageRoot, 'lib/records.mjs')];
  while (queue.length) {
    const file = queue.shift();
    if (seen.has(file)) continue;
    seen.add(file);
    const source = fs.readFileSync(file, 'utf8');
    const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    const name = path.relative(packageRoot, file).split(path.sep).join('/');
    assert.ok(!['lib/writer.mjs', 'lib/init.mjs'].includes(name), `${name} is reached from lib/accept.mjs or lib/records.mjs`);
    assert.doesNotMatch(code, WRITES, `${name} calls a function that writes`);
    assert.doesNotMatch(code, MODULES, `${name} imports a module that can write`);
    for (const m of source.matchAll(/^import .* from '(\.{1,2}\/[^']+)';$/gm)) queue.push(path.resolve(path.dirname(file), m[1]));
  }
  assert.deepEqual([...seen].map((f) => path.basename(f)).sort(), ['accept.mjs', 'binding.mjs', 'diagnostics.mjs', 'frontmatter.mjs', 'links.mjs', 'records.mjs', 'redaction.mjs', 'schema.mjs', 'text.mjs']);
});
