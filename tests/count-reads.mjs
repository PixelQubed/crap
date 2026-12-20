// Preload for reads.test.mjs: counts fs.readFileSync calls per file and writes them, as JSON, to CRAP_READ_LOG on exit.
import fs from 'node:fs';
import path from 'node:path';

const counts = {};
const readFileSync = fs.readFileSync;
fs.readFileSync = function countedReadFileSync(file, ...rest) {
  if (typeof file === 'string') counts[path.resolve(file)] = (counts[path.resolve(file)] ?? 0) + 1;
  return readFileSync.call(this, file, ...rest);
};
process.on('exit', () => fs.writeFileSync(process.env.CRAP_READ_LOG, JSON.stringify(counts)));
