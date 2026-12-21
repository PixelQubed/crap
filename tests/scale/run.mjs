// Opt-in scale benchmark: npm run test:scale -- [records]   (or CRAP_SCALE_N=5000 npm run test:scale)
// Builds a synthetic store, then prints the median of three runs of each command.
// Times include starting Node, so they are end-to-end figures for one process per command.
import os from 'node:os';
import { performance } from 'node:perf_hooks';
import { writeScaleStore } from './generate.mjs';
import { runCrap } from '../helpers.mjs';

const arg = process.argv[2] ?? process.env.CRAP_SCALE_N ?? '1000';
const n = Number(arg);
if (!Number.isInteger(n) || n < 5) {
  console.error(`test:scale: record count must be an integer of at least 5, not "${arg}"`);
  process.exit(2);
}
const RUNS = 3;

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const t0 = performance.now();
const store = writeScaleStore(n);
const generated = performance.now() - t0;
let failed = false;
try {
  // The first five records are one of each type; index 3 is the authority record that accepted decisions cite.
  const target = store.ids[3];
  const commands = [['check'], ['check', '--links'], ['list'], ['inspect', target]];
  console.log(`crap scale benchmark: ${n} records, median of ${RUNS} runs`);
  console.log(`node ${process.version}, ${process.platform} ${process.arch}, ${os.cpus().length} CPUs; generated in ${generated.toFixed(0)} ms`);
  console.log(`${'command'.padEnd(20)} ${'median ms'.padStart(10)}  exit`);
  for (const args of commands) {
    const times = [], statuses = new Set();
    for (let i = 0; i < RUNS; i++) {
      const start = performance.now();
      const r = runCrap(args, { cwd: store.root });
      times.push(performance.now() - start);
      statuses.add(r.status);
    }
    const status = [...statuses].join(',');
    if (status !== '0') failed = true;
    console.log(`${args.join(' ').padEnd(20)} ${median(times).toFixed(0).padStart(10)}  ${status}`);
  }
} finally {
  store.cleanup();
}
if (failed) {
  console.error('test:scale: a command did not exit 0 on the generated store');
  process.exitCode = 1;
}
