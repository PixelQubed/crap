// Creating a record: fill in a template, check the result as `crap check` would, and write it without overwriting.
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { TYPES, packageRoot, checkStore, temporaryName, CrapError } from './records.mjs';
import { parseRecord, formatFrontMatter, FrontMatterError } from './frontmatter.mjs';
import { relativeLinks } from './links.mjs';
import { titleProblem } from './text.mjs';

/** Who `--by` can name as having proposed a decision. */
export const PROPOSERS = ['human', 'agent'];

const usage = (message) => new CrapError('usage', message);

/** The ASCII slug of a title, at most 60 characters. Empty when the title has no ASCII letters or digits. */
export const slugify = (title) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

/**
 * A record's file name: <id>-<slug>.md, or <id>.md when the slug is empty or the record is not publishable, so that a
 * title that may not be published does not reach file names, Git logs or listings.
 */
export const fileName = (id, title, publishable = true) => { const slug = publishable ? slugify(title) : ''; return slug ? `${id}-${slug}.md` : `${id}.md`; };

/**
 * The classification of a new record: the one asked for, or else, in a public store, the first publishable one, and
 * elsewhere the template's when the store lists it. Never another one: the author chooses. A public store refuses a
 * classification that is not publishable, since `crap check` would.
 */
export function chooseClassification(config, requested, templateDefault) {
  const known = config.classifications;
  const publishable = config.publishable ?? [];
  if (requested !== undefined) {
    if (!known.includes(requested)) throw usage(`--classification "${requested}" is not in ${config.file ? 'crap/config.json' : 'the default list'}: ${known.join(', ')}`);
    if (config.public && !publishable.includes(requested)) throw usage(`this store is public ("public": true in crap/config.json), so it cannot hold a ${requested} record; publishable: ${publishable.join(', ')}. Keep the record in a store that is not public`);
    return requested;
  }
  if (config.public) {
    if (!publishable.length) throw usage('this store is public, but crap/config.json lists no publishable classification');
    return publishable[0];
  }
  if (!known.includes(templateDefault)) throw usage(`this store has no "${templateDefault}" classification; choose one with --classification <name> (${known.join(', ')})`);
  return templateDefault;
}

/** The template for a record type, read as { data, body }. Its values may hold {{id}}, {{title}} and {{date}}. */
function readTemplate(type) {
  const t = TYPES[type];
  return parseRecord(fs.readFileSync(path.join(packageRoot, 'templates', `${t.dir === 'decisions' ? 'decision' : t.dir}.md`), 'utf8'));
}

/**
 * Prepare a new record in memory, without writing anything.
 *
 *   type            decision | proposal | challenge | authority | evidence
 *   title           validated with titleProblem() and stored exactly
 *   crapDir, config the store and its configuration (loadConfig)
 *   classification  optional; see chooseClassification()
 *   by              optional, decisions only: human or agent, written to proposed_by
 *   date            YYYY-MM-DD
 *   id              optional; a fresh random id by default
 *
 * Returns { id, file, text }. Throws CrapError('usage') when the input cannot make a record that passes `crap check`.
 */
export function prepareRecord({ type, title, crapDir, config, classification, by, date, id }) {
  const problem = titleProblem(title);
  if (problem) throw usage(problem);
  if (by !== undefined) {
    if (type !== 'decision') throw usage('--by sets "proposed_by", which only decisions have');
    if (!PROPOSERS.includes(by)) throw usage(`--by must be one of: ${PROPOSERS.join(', ')}`);
  }
  const t = TYPES[type];
  const template = readTemplate(type);
  // Independent branches cannot see each other's counters or locks. Use a fresh 96-bit value,
  // even when two writers on separate branches use the same title at the same time.
  const recordId = id ?? `${t.prefix}-R${randomBytes(12).toString('hex')}`;
  // One pass with a function: the title is inserted as it is, never scanned for {{...}} or $ patterns.
  const values = { id: recordId, title, date };
  const fill = (s) => s.replace(/\{\{(id|title|date)\}\}/g, (_, key) => values[key]);
  const data = {};
  for (const [k, v] of Object.entries(template.data)) data[k] = Array.isArray(v) ? v.map(fill) : fill(v);
  data.classification = chooseClassification(config, classification, template.data.classification);
  if (by !== undefined) data.proposed_by = [by];
  const file = path.join(crapDir, t.dir, fileName(recordId, title, config.publishable.includes(data.classification)));
  let front;
  try {
    front = formatFrontMatter(data);
  } catch (e) {
    // A value that front matter cannot hold, such as a classification with a tab in it, is the caller's input.
    if (e instanceof FrontMatterError) throw usage(`the new record could not be written: ${e.message}`);
    throw e;
  }
  const text = `${front}\n${fill(template.body)}`;
  verify({ type, file, text, data, config });
  return { id: recordId, file, text };
}

/** Refuse a prepared record that would not read back as the same data, or would not pass `crap check` on its own. */
function verify({ type, file, text, data, config }) {
  let parsed;
  try {
    parsed = parseRecord(text);
  } catch (e) {
    throw usage(`the new record could not be read back: ${e.message}`);
  }
  if (parsed.legacy.length) throw usage(`the new record is not in the front-matter grammar: ${parsed.legacy[0].message}`);
  if (JSON.stringify(parsed.data) !== JSON.stringify(data)) {
    const k = [...new Set([...Object.keys(data), ...Object.keys(parsed.data)])].find((key) => JSON.stringify(parsed.data[key]) !== JSON.stringify(data[key]));
    throw usage(`the new record would not store "${k}" exactly`);
  }
  const rec = { file, name: path.basename(file), folderType: type, ...parsed };
  const { problems } = checkStore({ config, records: [rec], byId: new Map([[data.id, rec]]), ambiguous: new Set(), diagnostics: [] });
  const reasons = problems.map((p) => `${p.message} [${p.code}]`);
  // The title is also the heading. A link there would be checked as a link in the record.
  for (const { target } of relativeLinks(text)) reasons.push(`the title would put a link to "${target}" in the record's heading; leave the link out of the title`);
  if (reasons.length) throw usage(`the new record would not pass "crap check": ${reasons.join('; ')}`);
}

/**
 * Create `file` with `text`, never replacing an existing file. The text is written to a temporary file in
 * the same folder (see TEMPORARY_FILE in records.mjs) and then hard-linked to its name, which fails if the
 * name exists, so no reader ever sees a partly written record. Where the file system has no hard links,
 * the temporary file is renamed instead, after checking that the name is free; another writer could take
 * the name between the check and the rename, which a random id makes very unlikely.
 * The temporary file is then removed. Removing it is best effort: a failure never hides the outcome
 * of the write. Returns the temporary file's path if it was left behind (`crap check` reports it), else null.
 */
export function writeNew(file, text, id) {
  const tmp = path.join(path.dirname(file), temporaryName(id, randomBytes(4).toString('hex')));
  const taken = () => new CrapError('internal', `${path.basename(file)} already exists; nothing was written`);
  let fd, leftover = null;
  try {
    fd = fs.openSync(tmp, 'wx');
    fs.writeFileSync(fd, text);
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    try {
      fs.linkSync(tmp, file);
    } catch (e) {
      if (e.code === 'EEXIST') throw taken();
      if (fs.lstatSync(file, { throwIfNoEntry: false })) throw taken();
      fs.renameSync(tmp, file);
    }
  } finally {
    if (fd !== undefined) try { fs.closeSync(fd); } catch { /* the original error is the one to report */ }
    if (!removeQuietly(tmp)) leftover = tmp;
  }
  return leftover;
}

/** Remove a file if it exists, retrying briefly, for example while a virus scanner holds it. Never throws. */
function removeQuietly(file) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      fs.rmSync(file, { force: true });
      return true;
    } catch {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25 * (attempt + 1));
    }
  }
  return false;
}
