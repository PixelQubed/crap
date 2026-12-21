// "crap init": create a store explicitly, so that no other command ever creates one by accident.
import fs from 'node:fs';
import path from 'node:path';
import { TYPES, DEFAULT_CONFIG, FORMAT, findStoreFrom } from './records.mjs';
import { CrapError, pathKey } from './diagnostics.mjs';

// Written like CRAP's own crap/config.json: the format first, then one classification list on one line.
const configText = () => `{\n  "format": ${FORMAT},\n  "classifications": ${JSON.stringify(DEFAULT_CONFIG.classifications).replace(/","/g, '", "')},\n  "publishable": ${JSON.stringify(DEFAULT_CONFIG.publishable)}\n}\n`;

// Git does not keep empty folders, so this file and config.json are what a fresh clone has of the store.
const readmeText = () => `# Records

This folder holds the provenance records of this project, kept with [CRAP](https://github.com/PixelQubed/crap): what was decided and why, who proposed it, what humans and agents each contributed, and what authority accepted it.

| Folder | Records |
|---|---|
${Object.values(TYPES).map((t) => `| \`${t.dir}/\` | \`${t.prefix}-<key>-<slug>.md\` |`).join('\n')}

A record that may not be published is named by its ID alone, such as \`CRAP-<key>.md\`, so that its title does not show. New records are classified \`project\`, which is not publishable, so they are named this way until \`--classification public\` is given. If this repository is public, set \`"public": true\` in \`config.json\`: \`crap check\` then refuses records that may not be published, and \`crap new\` defaults to \`public\`.

Create records with \`crap new\`, and validate them with \`crap check\`. A new record is a draft. A decision is accepted only by a SIGH record that quotes a human's own words.
`;

const inside = (dir, parent) => { const r = path.relative(parent, dir); return r === '' || (!r.startsWith('..') && !path.isAbsolute(r)); };

/**
 * Create a store: <project>/crap with README.md, the five type folders and, last, config.json. Anything that exists is left
 * as it is, so a store that was only half made, which has no config.json, is completed by running init again.
 * When the project folder is itself named "crap" and has no config.json, the store is that folder, not <project>/crap/crap.
 *
 * Refuses (store.exists) when a store already exists there, when the folder is inside a store's folder, and, unless `nested`
 * allows a separate store inside the project of another, when a store found by the upward walk covers the folder.
 * `show` formats a path for a message. Returns { crapDir, created }, with `created` the files and folders this call
 * made, relative to crapDir.
 */
export function initStore(project, { nested = false, show = (p) => p } = {}) {
  const given = path.resolve(project);
  const exists = (store) => new CrapError('store.exists', `a store already exists at ${show(store)}`);
  const covering = findStoreFrom(given);
  if (covering) {
    if (covering === given || covering === path.join(given, 'crap')) throw exists(covering);
    if (inside(given, covering)) throw new CrapError('store.exists', `${show(given)} is inside the store at ${show(covering)}; a store cannot be created inside a store`);
    if (!nested) throw new CrapError('store.exists', `the store at ${show(covering)} already covers this folder; use --nested to create a separate store here`);
  }
  const crapDir = pathKey(path.basename(given)) === 'crap' ? given : path.join(given, 'crap');
  if (fs.existsSync(crapDir) && !fs.statSync(crapDir).isDirectory()) throw new CrapError('store.exists', `${show(crapDir)} exists and is not a folder`);
  const created = [];
  // Another init may make the same item first; whichever gets there first has made it.
  const make = (rel, create) => {
    if (fs.existsSync(path.join(crapDir, rel))) return;
    try { create(path.join(crapDir, rel)); } catch (e) { if (e.code === 'EEXIST') return; throw e; }
    created.push(rel);
  };
  fs.mkdirSync(crapDir, { recursive: true });
  make('README.md', (f) => fs.writeFileSync(f, readmeText(), { flag: 'wx' }));
  for (const t of Object.values(TYPES)) make(t.dir, (f) => fs.mkdirSync(f));
  // config.json is what makes the folder a store, so it is written last. If it is already there, another init finished first.
  try { fs.writeFileSync(path.join(crapDir, 'config.json'), configText(), { flag: 'wx' }); } catch (e) { if (e.code === 'EEXIST') throw exists(crapDir); throw e; }
  created.unshift('config.json');
  return { crapDir, created };
}
