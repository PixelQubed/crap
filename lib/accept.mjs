// "crap accept": the "decides:" line that binds a SIGH acceptance, rejection or review to a decision's current Decision
// section. This module only reads. It and every module it imports call no function that writes a file, and
// tests/accept.test.mjs checks that.
import { decisionDigest } from './binding.mjs';
import { CrapError } from './diagnostics.mjs';
import { escapeUnsafe, escapeJson } from './text.mjs';

export const ACCEPT_NOTE = 'This line goes in the front matter of the SIGH acceptance, rejection or review that quotes the human\'s own words. crap accept writes nothing and accepts nothing. A decision, override or delegation names the decision by its ID alone.';

/**
 * The entry for the decision `id` in a loaded store: { id, digest, decides, line }. Throws CrapError usage when the
 * id is ambiguous or missing, names a record that is not a decision, or names a decision without one Decision section
 * with text. `show` turns a file into the path printed in a message.
 */
export function acceptEntry({ records, byId, ambiguous }, id, show = String) {
  if (ambiguous.has(id)) throw new CrapError('usage', `ambiguous id ${id}: ${records.filter((r) => r.data.id === id).map((r) => show(r.file)).join(', ')}`);
  const rec = byId.get(id);
  if (!rec) throw new CrapError('usage', `no record ${id}`);
  if (rec.data.type !== 'decision') throw new CrapError('usage', `${id} is not a decision; only a decision is accepted or rejected`);
  const { digest, problem } = decisionDigest(rec.body);
  if (problem) throw new CrapError('usage', `${id} ${problem}; nothing can be bound to it`);
  const decides = `${id}@${digest}`;
  return { id, digest, decides, line: `decides: [${decides}]` };
}

/** What "crap accept" prints: { stdout, stderr }, each a string, possibly empty, without a final line break. */
export function formatAccept(entry, { json = false } = {}) {
  if (json) return { stdout: escapeJson(JSON.stringify({ ...entry, note: ACCEPT_NOTE }, null, 1)), stderr: '' };
  return { stdout: escapeUnsafe(entry.line), stderr: ACCEPT_NOTE };
}
