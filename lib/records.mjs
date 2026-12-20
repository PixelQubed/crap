// Loading CRAP records and checking the rules that span records.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRecord, FrontMatterError } from './frontmatter.mjs';
import { validate, assertSupported } from './schema.mjs';

export const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const schema = JSON.parse(fs.readFileSync(path.join(packageRoot, 'schemas/record.schema.json'), 'utf8'));
assertSupported(schema);

/** Each record type: its id prefix, folder, and the body sections it must have. */
export const TYPES = {
  decision: { prefix: 'CRAP', dir: 'decisions', sections: ['Problem', 'Human contribution', 'Agent contribution', 'Alternatives', 'Challenges', 'Evidence', 'Decision', 'Consequences', 'Revisions'] },
  proposal: { prefix: 'PISS', dir: 'piss', sections: ['Proposal', 'Rationale', 'Assumptions', 'Validation', 'Outcome'] },
  challenge: { prefix: 'SNITCH', dir: 'snitch', sections: ['Original position', 'Challenge', 'Evidence', 'Resolution', 'What was learned'] },
  authority: { prefix: 'SIGH', dir: 'sigh', sections: ['Statement', 'Scope'] },
  evidence: { prefix: 'EV', dir: 'evidence', sections: ['Claim', 'Source', 'Reproduction'] },
};
const typeByPrefix = Object.fromEntries(Object.entries(TYPES).map(([t, v]) => [v.prefix, t]));

export const DEFAULT_CONFIG = {
  // Least to most restrictive. Projects may rename, add or reorder in crap/config.json.
  classifications: ['public', 'project', 'research', 'restricted', 'confidential', 'personal'],
  publishable: ['public'],
};

export function loadConfig(crapDir) {
  const file = path.join(crapDir, 'config.json');
  if (!fs.existsSync(file)) return { ...DEFAULT_CONFIG, file: null };
  const cfg = JSON.parse(fs.readFileSync(file, 'utf8'));
  const out = { ...DEFAULT_CONFIG, ...cfg, file };
  if (!Array.isArray(out.classifications) || !out.classifications.length) throw new Error(`${file}: classifications must be a non-empty list`);
  for (const p of out.publishable) if (!out.classifications.includes(p)) throw new Error(`${file}: publishable "${p}" is not a classification`);
  return out;
}

/** Find the crap/ folder for a project root, or accept a crap/ folder directly. */
export function resolveCrapDir(root) {
  const r = path.resolve(root);
  if (path.basename(r) === 'crap' && fs.existsSync(path.join(r, 'decisions'))) return r;
  return path.join(r, 'crap');
}

export function loadRecords(crapDir) {
  const records = [], problems = [];
  for (const [type, t] of Object.entries(TYPES)) {
    const dir = path.join(crapDir, t.dir);
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir).filter((n) => n.endsWith('.md')).sort()) {
      const file = path.join(dir, name);
      try {
        const { data, body, bodyLine } = parseRecord(fs.readFileSync(file, 'utf8'));
        records.push({ file, name, folderType: type, data, body, bodyLine });
      } catch (e) {
        problems.push({ file, message: e instanceof FrontMatterError ? e.message : String(e) });
      }
    }
  }
  return { records, problems };
}

const headings = (body) => new Set([...body.matchAll(/^##\s+(.+?)\s*$/gm)].map((m) => m[1]));
const refFields = ['refs', 'evidence', 'derived_from', 'supersedes'];
// SIGH kinds that can accept or reject a decision. An objective or constraint is context, not approval.
export const DECIDING_KINDS = ['decision', 'acceptance', 'rejection', 'review', 'override', 'delegation'];

export function checkRecords(crapDir) {
  const config = loadConfig(crapDir);
  const { records, problems } = loadRecords(crapDir);
  const add = (rec, message) => problems.push({ file: rec.file, id: rec.data.id, message });
  const byId = new Map();
  const ambiguous = new Set();
  const rank = (c) => config.classifications.indexOf(c);

  for (const rec of records) {
    const d = rec.data;
    for (const e of validate(schema, d)) add(rec, `${e.path} ${e.message}`);
    if (typeof d.id !== 'string' || !d.id) continue;
    if (byId.has(d.id)) {
      add(rec, `duplicate id ${d.id} (also ${path.basename(byId.get(d.id).file)})`);
      ambiguous.add(d.id);
    } else byId.set(d.id, rec);
    const expectType = typeByPrefix[d.id.split('-')[0]];
    if (expectType && expectType !== rec.folderType) add(rec, `${d.id} belongs in ${TYPES[expectType].dir}/, not ${TYPES[rec.folderType].dir}/`);
    if (d.type && d.type !== rec.folderType) add(rec, `type "${d.type}" does not match its folder ${TYPES[rec.folderType].dir}/`);
    if (!rec.name.startsWith(`${d.id}-`) && rec.name !== `${d.id}.md`) add(rec, `file name must start with "${d.id}-"`);
    if (d.classification && rank(d.classification) < 0) add(rec, `classification "${d.classification}" is not in ${config.file ? 'crap/config.json' : 'the default list'}: ${config.classifications.join(', ')}`);
    const have = headings(rec.body);
    for (const s of TYPES[rec.folderType].sections) if (!have.has(s)) add(rec, `missing section "## ${s}"`);
  }

  // Never choose a winner for a conflicted authority, evidence or lineage link.
  const get = (id) => ambiguous.has(id) ? undefined : byId.get(id)?.data;
  for (const rec of records) {
    const d = rec.data;
    if (!d.id) continue;
    // Every reference resolves.
    const checkRef = (field, id) => {
      if (ambiguous.has(id)) add(rec, `${field}: ${id} is ambiguous`);
      else if (!byId.has(id)) add(rec, `${field}: ${id} does not exist`);
    };
    for (const f of refFields) for (const id of d[f] ?? []) checkRef(f, id);
    for (const f of ['superseded_by', 'promoted_to', 'declassified_by']) if (d[f]) checkRef(f, d[f]);
    if (d.authority && d.authority !== 'none') checkRef('authority', d.authority);

    // No fabricated approval: an accepted or rejected decision cites a human authority record that was not revoked.
    if (d.type === 'decision' && ['accepted', 'rejected'].includes(d.status) && !ambiguous.has(d.authority)) {
      const a = get(d.authority);
      if (!a) add(rec, `${d.status === 'accepted' ? 'an' : 'a'} ${d.status} decision needs "authority:" naming the SIGH record that ${d.status === 'accepted' ? 'accepted' : 'rejected'} it`);
      else if (a.type !== 'authority') add(rec, `authority: ${d.authority} is not a SIGH record`);
      else if (a.status === 'revoked') add(rec, `authority: ${d.authority} was revoked`);
      else if (!DECIDING_KINDS.includes(a.kind)) add(rec, `authority: ${d.authority} is a ${a.kind}; only ${DECIDING_KINDS.join(', ')} can decide`);
    }
    if (d.type === 'decision' && d.status === 'proposed' && d.authority && d.authority !== 'none') {
      const a = get(d.authority);
      if (a && !['delegation', 'objective', 'constraint'].includes(a.kind)) add(rec, `a proposed decision can cite only an objective, constraint or delegation as context, not a ${a.kind}`);
    }
    // Lifecycle links.
    if (d.status === 'superseded' && !d.superseded_by) add(rec, 'a superseded record needs "superseded_by:"');
    if (d.superseded_by && d.status !== 'superseded') add(rec, '"superseded_by:" needs status superseded');
    if (d.type === 'proposal' && d.status === 'promoted') {
      if (!d.promoted_to) add(rec, 'a promoted proposal needs "promoted_to:" naming its decision');
      else if (get(d.promoted_to) && get(d.promoted_to).type !== 'decision') add(rec, `promoted_to: ${d.promoted_to} is not a decision`);
    }
    if (d.declassified_by && !ambiguous.has(d.declassified_by) && get(d.declassified_by)?.type !== 'authority') add(rec, `declassified_by: ${d.declassified_by} is not a SIGH record`);

    // Never silently promote an inference: verified needs cited evidence unless observed directly.
    if (['verified', 'partially-verified'].includes(d.verification) && ['inferred', 'unknown', 'derived'].includes(d.origin) && !(d.evidence ?? []).length)
      add(rec, `origin "${d.origin}" cannot be ${d.verification} without "evidence:"`);
    if (d.type === 'evidence' && d.verification === 'verified' && d.origin === 'unknown') add(rec, 'evidence of unknown origin cannot be verified');

    // Classification inheritance: content derived from a source is at least as restricted, unless a human declassified it.
    if (rank(d.classification) >= 0) for (const id of d.derived_from ?? []) {
      const src = get(id);
      if (src && rank(src.classification) > rank(d.classification) && !d.declassified_by)
        add(rec, `derived from ${id} (${src.classification}) but classified ${d.classification}; raise it or cite "declassified_by:"`);
    }
    if ((d.recipients ?? []).length && config.publishable.includes(d.classification))
      add(rec, `"recipients:" restricts who may receive it, but ${d.classification} is publishable; use a restricted classification`);
  }
  return { config, records, problems };
}
