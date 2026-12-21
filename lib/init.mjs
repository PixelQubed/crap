// "crap init": create a store explicitly, so that no other command ever creates one by accident.
import fs from 'node:fs';
import path from 'node:path';
import { TYPES, DEFAULT_CONFIG, findStoreFrom } from './records.mjs';
import { CrapError } from './diagnostics.mjs';

// Written like CRAP's own crap/config.json: one classification list on one line.
const configText = () => `{\n  "classifications": ${JSON.stringify(DEFAULT_CONFIG.classifications).replace(/","/g, '", "')},\n  "publishable": ${JSON.stringify(DEFAULT_CONFIG.publishable)}\n}\n`;

// Git does not keep empty folders, so this file and config.json are what a fresh clone has of the store.
const readmeText = () => `# Records

This folder holds the provenance records of this project, kept with [CRAP](https://github.com/PixelQubed/crap): what was decided and why, who proposed it, what humans and agents each contributed, and what authority accepted it.

| Folder | Records |
|---|---|
${Object.values(TYPES).map((t) => `| \`${t.dir}/\` | \`${t.prefix}-<key>-<slug>.md\` |`).join('\n')}

Create records with \`crap new\`, and validate them with \`crap check\`. A new record is a draft. A decision is accepted only by a SIGH record that quotes a human's own words.
`;

/**
 * Create <project>/crap with config.json, README.md and the five type folders. Anything that exists is left as it is.
 * Refuses (store.exists) when a store already covers the project folder, found by the same upward walk as the other
 * commands, unless `nested` allows a separate store inside it; a store that is already at <project>/crap is always refused.
 * `show` formats a path for a message. Returns { crapDir, created }, with `created` the files and folders made, relative to crapDir.
 */
export function initStore(project, { nested = false, show = (p) => p } = {}) {
  const root = path.resolve(project);
  const crapDir = path.join(root, 'crap');
  const covering = findStoreFrom(root);
  if (covering) {
    const here = path.resolve(covering) === crapDir || path.resolve(covering) === root;
    if (here) throw new CrapError('store.exists', `a store already exists at ${show(covering)}`);
    if (!nested) throw new CrapError('store.exists', `the store at ${show(covering)} already covers this folder; use --nested to create a separate store here`);
  }
  if (fs.existsSync(crapDir) && !fs.statSync(crapDir).isDirectory()) throw new CrapError('store.exists', `${show(crapDir)} exists and is not a folder`);
  const created = [];
  const make = (rel, create) => {
    const target = path.join(crapDir, rel);
    if (fs.existsSync(target)) return;
    create(target);
    created.push(rel);
  };
  fs.mkdirSync(crapDir, { recursive: true });
  make('config.json', (f) => fs.writeFileSync(f, configText(), { flag: 'wx' }));
  make('README.md', (f) => fs.writeFileSync(f, readmeText(), { flag: 'wx' }));
  for (const t of Object.values(TYPES)) make(t.dir, (f) => fs.mkdirSync(f));
  return { crapDir, created };
}
