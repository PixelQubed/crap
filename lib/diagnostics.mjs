// Problem codes and the diagnostic object every command reports. docs/cli.md lists the same codes.

/**
 * Each code and its severity. A warning fails a command only with --strict; `fatal` codes stop the command with exit 2.
 * An `info` note is for the reader and never affects the exit code; it is reported apart from the problems.
 */
export const CODES = {
  'file.unreadable': 'error', // a Markdown file could not be read
  'parse.frontmatter': 'error', // a record's front matter cannot be read
  'frontmatter.legacy': 'error', // a front-matter line in a form earlier versions read, outside the grammar
  'schema.invalid': 'error', // a front-matter field breaks the record schema, or is not a field of the record's type
  'id.duplicate': 'error', // more than one record has the same id
  'id.folder': 'error', // the id prefix or the type does not match the record's folder
  'file.name': 'error', // the file name does not start with the record's id
  'section.missing': 'error', // a required body section is missing
  'ref.missing': 'error', // a reference names a record that does not exist
  'ref.ambiguous': 'error', // a reference names an id that more than one record has
  'ref.type': 'error', // a reference names a record of the wrong type
  'authority.missing': 'error', // an accepted or rejected decision names no authority record
  'authority.revoked': 'error', // a decision's authority record was revoked
  'authority.kind': 'error', // the authority record's kind cannot decide, or cannot be cited by a proposed decision
  'authority.polarity': 'error', // an accepted decision cites a rejection, or a rejected decision an acceptance
  'authority.superseded': 'error', // a decision's authority had been superseded when it was given, or the order is unknown
  'authority.ended': 'warning', // a decision's authority was superseded or revoked after it was given; the decision stands
  'binding.missing': 'error', // a decision's authority record does not name it in "decides:"
  'binding.digest': 'error', // an acceptance or rejection's digest does not match the decision's Decision section
  'binding.form': 'error', // a "decides:" list on the wrong record or kind, or an entry with or without a digest wrongly
  'binding.target': 'error', // a "decides:" entry names a record that is not a decision
  'declassification.self': 'error', // a record names itself in "declassified_by:"
  'declassification.revoked': 'error', // the SIGH record that declassified a record was revoked
  'declassification.kind': 'error', // the declassifying SIGH record's kind cannot decide
  'declassification.superseded': 'warning', // the declassifying SIGH record was superseded
  'lineage.status': 'error', // a lifecycle link and the status disagree
  'lineage.self': 'error', // a record names itself in "supersedes:" or "superseded_by:"
  'lineage.cycle': 'error', // "superseded_by:" links form a loop
  'lineage.type': 'error', // a record is superseded by, or supersedes, a record of another type
  'lineage.mismatch': 'error', // "superseded_by:" and the successor's "supersedes:" disagree
  'lineage.successor': 'error', // a decision is superseded by a decision that is not accepted
  'verification.evidence': 'error', // a claim is marked verified without the evidence its origin needs
  'evidence.self': 'error', // a record cites itself in "evidence:"
  'verification.grounding': 'error', // a verified inference's evidence leads to no live, non-inferential evidence
  'verification.uncited': 'warning', // a proposal is marked verified but cites no evidence
  'classification.unknown': 'error', // the classification is not in the configured list
  'classification.inheritance': 'error', // derived content is less restricted than its source
  'classification.recipients': 'error', // recipients are named on a publishable record
  'publication.classification': 'error', // a public store holds a record whose classification is not publishable
  'publication.redaction': 'error', // a public store holds a redaction block, which only exports remove
  'store.unrecognised': 'warning', // a Markdown file under crap/ is not read as a record
  'store.temporary': 'warning', // a temporary file left in a type folder by an interrupted "crap new"
  'store.nested': 'warning', // another store below the project folder, which this check does not read
  'link.missing': 'error', // a relative link points at a file that does not exist
  'link.anchor': 'error', // a link's #fragment matches no heading
  'link.malformed': 'error', // a link target cannot be decoded
  'history.removed': 'warning', // a record, or a whole store, that existed at the revision given to --since is gone
  'history.unreadable': 'warning', // a record file at the revision cannot be read, by this version or earlier ones, so it was not compared
  'history.store': 'warning', // there was no store at this place at the revision, so nothing was compared
  'history.frozen': 'error', // a field that carries authority, or a delegation's Scope, changed after it was set
  'history.status': 'error', // a record's status moved backwards since the revision
  'history.decided': 'error', // an accepted or rejected decision's Decision text changed and no new SIGH record decided it
  'history.digest': 'error', // a SIGH record that existed at the revision had its kind, statement or "decides:" changed
  'history.authority': 'error', // a decided decision's "authority:" was replaced
  'history.reused': 'error', // an ID that existed at the revision now names a different record
  'history.publishable': 'warning', // the store now publishes a classification it did not, or is no longer public
  'history.accepted': 'info', // a decision became accepted or rejected since the revision, or was decided again
  'usage': 'fatal', // the command line is wrong, or names a record that cannot be chosen
  'store.missing': 'fatal', // there is no crap/ store to read; "crap init" creates one
  'store.exists': 'fatal', // "crap init" would create a store where one already covers the folder
  'config.invalid': 'fatal', // crap/config.json is not valid JSON or has values of the wrong type
  'config.format': 'fatal', // crap/config.json states a store format newer than this tool reads
  'history.unavailable': 'fatal', // --since cannot read the history: no repository, no such revision or a shallow clone
  'internal': 'fatal', // an unexpected failure
};

/**
 * Codes whose rule applies in full from a store format: an error in a store of that format or later, and a warning in an
 * older one, so that a rule added to the specification does not fail a store written before it.
 */
export const FROM_FORMAT = {
  'frontmatter.legacy': 1,
  'authority.superseded': 1,
  'binding.missing': 1,
  'binding.digest': 1,
  'binding.form': 1,
  'binding.target': 1,
};

// On these platforms the file system usually ignores case, so crap/Decisions/ on disk is crap/decisions/.
const caseInsensitive = ['win32', 'darwin'].includes(process.platform);
/** A key that compares two spellings of the same path as equal where the file system ignores case. */
export const pathKey = (p) => (caseInsensitive ? p.toLowerCase() : p);

/** The message for a file that could not be read: the system's error code, without the absolute path. */
export const unreadable = (e) => `cannot read the file: ${e?.code ?? e?.message ?? e}`;

/**
 * One problem: { code, severity: 'error' | 'warning' | 'info', file, line?, id?, message }. `format`, the store's format, makes
 * a code in FROM_FORMAT a warning in a store older than the format its rule applies from. `extra` adds fields after the message.
 */
export function diagnostic(code, file, message, { line, id, format, extra } = {}) {
  let severity = CODES[code];
  if (!['error', 'warning', 'info'].includes(severity)) throw new Error(`unknown problem code "${code}"`);
  if (code in FROM_FORMAT && Number.isInteger(format) && format < FROM_FORMAT[code]) severity = 'warning';
  const d = { code, severity, file };
  if (line) d.line = line;
  if (typeof id === 'string' && id) d.id = id;
  d.message = message;
  return extra ? Object.assign(d, extra) : d;
}

/**
 * A failure that stops a command from running (exit 2), as opposed to a problem in the records.
 * `reason` is the message without the file; `file`, when known, is the file at fault.
 */
export class CrapError extends Error {
  constructor(code, reason, file) {
    super(file ? `${file}: ${reason}` : reason);
    if (CODES[code] !== 'fatal') throw new Error(`"${code}" is not a code that stops a command`);
    this.code = code;
    this.reason = reason;
    this.file = file;
  }
}
