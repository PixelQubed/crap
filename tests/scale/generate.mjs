// Deterministic generator for a large synthetic store. Used by tests/scale/run.mjs, never by `npm test`.
//
//   generate(n, { seed })  -> an array of record descriptions (see renderRecord in ../helpers.mjs)
//   writeScaleStore(n, { seed, prefix }) -> { root, crapDir, ids, cleanup }
//
// The same n and seed always give the same records. The mix is about 35% decisions, 20% proposals,
// 10% challenges, 10% authority records and 25% evidence. Records cite earlier records through
// `refs` and `evidence`, and link to each other in their bodies, with and without #anchors.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TYPES, DEFAULT_CONFIG } from '../../lib/records.mjs';
import { renderRecord, slugify, removeTmp } from '../helpers.mjs';

// mulberry32: a small seeded generator, so runs are comparable across machines.
function prng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Cumulative share of the mix, in a fixed order. The first records are always one of each
// type, so every reference below has something to point at.
const MIX = [['decision', 0.35], ['proposal', 0.55], ['challenge', 0.65], ['authority', 0.75], ['evidence', 1]];
const ANCHOR = { decision: 'problem', proposal: 'proposal', challenge: 'challenge', authority: 'statement', evidence: 'claim' };

const idOf = (type, n) => `${TYPES[type].prefix}-${String(n).padStart(4, '0')}`;

export function generate(n, { seed = 1 } = {}) {
  const rand = prng(seed);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const byType = Object.fromEntries(Object.keys(TYPES).map((t) => [t, []]));
  const order = Object.keys(TYPES);
  const specs = [];
  for (let i = 0; i < n; i++) {
    const roll = rand();
    const type = i < order.length ? order[i] : MIX.find(([, share]) => roll < share)[0];
    const id = idOf(type, byType[type].length + 1);
    const title = `Synthetic ${type} number ${i + 1}`;
    const earlier = specs.length ? specs : null;
    const refs = [], links = [];
    for (let k = 0; earlier && k < 1 + Math.floor(rand() * 3); k++) {
      const target = pick(earlier);
      if (target.id === id || refs.includes(target.id)) continue;
      refs.push(target.id);
      const rel = `../${TYPES[target.type].dir}/${target.id}-${slugify(target.title)}.md`;
      links.push(`[${target.id}](${rel}${rand() < 0.5 ? `#${ANCHOR[target.type]}` : ''})`);
    }
    const spec = { id, type, title, refs, sections: {} };
    if (type === 'decision') {
      const approvals = byType.authority.map((a) => a.id);
      if (rand() < 0.1 && approvals.length) Object.assign(spec, { status: 'accepted', authority: pick(approvals) });
      if (byType.evidence.length && rand() < 0.5) spec.evidence = [pick(byType.evidence).id];
    } else if (type === 'authority') Object.assign(spec, { kind: 'acceptance', status: 'active' });
    else if (type === 'proposal' && byType.evidence.length && rand() < 0.5) Object.assign(spec, { evidence: [pick(byType.evidence).id], verification: 'partially-verified' });
    if (links.length) spec.sections[TYPES[type].sections[0]] = `See ${links.join(', ')}.`;
    if (!spec.refs.length) delete spec.refs;
    byType[type].push(spec);
    specs.push(spec);
  }
  return specs;
}

/** Write generate(n) into a fresh temporary project. */
export function writeScaleStore(n, { seed = 1, prefix = 'crap-scale-' } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  fs.mkdirSync(path.join(root, '.git'));
  const crapDir = path.join(root, 'crap');
  for (const t of Object.values(TYPES)) fs.mkdirSync(path.join(crapDir, t.dir), { recursive: true });
  fs.writeFileSync(path.join(crapDir, 'config.json'), `${JSON.stringify(DEFAULT_CONFIG, null, 2)}\n`);
  const specs = generate(n, { seed });
  for (const spec of specs) {
    const { relFile, text } = renderRecord(spec);
    fs.writeFileSync(path.join(crapDir, relFile), text);
  }
  return { root, crapDir, ids: specs.map((s) => s.id), cleanup: () => removeTmp(root) };
}
