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

test('check --links, list and inspect read each record at most about once', () => {
  const n = 200;
  const store = writeScaleStore(n, { prefix: 'crap-reads-' });
  try {
    const log = path.join(store.root, 'reads.json');
    for (const args of [['check', '--links'], ['list'], ['inspect', store.ids[3]]]) {
      const r = spawnSync(process.execPath, ['--import', preload, cli, ...args], { cwd: store.root, encoding: 'utf8', env: { ...process.env, CRAP_READ_LOG: log } });
      assert.equal(r.status, 0, r.stdout + r.stderr);
      const counts = JSON.parse(fs.readFileSync(log, 'utf8'));
      const recordReads = Object.entries(counts).filter(([file]) => file.startsWith(store.crapDir + path.sep) && file.endsWith('.md'));
      const total = recordReads.reduce((sum, [, c]) => sum + c, 0);
      assert.ok(total <= n * 1.1, `${args.join(' ')}: ${total} reads for ${n} records`);
    }
  } finally { store.cleanup(); }
});
