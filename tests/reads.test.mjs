// Each command reads each record file once: the link checker reuses the text the loader read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { writeScaleStore } from './scale/generate.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const cli = path.join(here, '../bin/crap.mjs');
const preload = pathToFileURL(path.join(here, 'count-reads.mjs')).href;
// The loader may read a handful of files besides the records; anything near two reads per record fails.
const SLACK = 5;

test('check, check --links, list and inspect read each record file once', () => {
  const n = 200;
  const store = writeScaleStore(n, { prefix: 'crap-reads-' });
  try {
    const crapDir = fs.realpathSync.native(store.crapDir) + path.sep;
    const log = path.join(store.root, 'reads.json');
    for (const args of [['check'], ['check', '--links'], ['list'], ['inspect', store.ids[3]]]) {
      fs.rmSync(log, { force: true });
      const r = spawnSync(process.execPath, ['--import', preload, cli, ...args], { cwd: store.root, encoding: 'utf8', env: { ...process.env, CRAP_READ_LOG: log } });
      assert.equal(r.status, 0, r.stdout + r.stderr);
      const counts = Object.entries(JSON.parse(fs.readFileSync(log, 'utf8')));
      assert.ok(counts.length, `${args.join(' ')}: the counter saw no reads`);
      const recordReads = counts
        .map(([file, c]) => [fs.realpathSync.native(file), c])
        .filter(([file]) => file.startsWith(crapDir) && file.endsWith('.md'));
      const total = recordReads.reduce((sum, [, c]) => sum + c, 0);
      assert.ok(total >= n, `${args.join(' ')}: only ${total} reads counted for ${n} records`);
      assert.ok(total <= n + SLACK, `${args.join(' ')}: ${total} reads for ${n} records`);
    }
  } finally { store.cleanup(); }
});
