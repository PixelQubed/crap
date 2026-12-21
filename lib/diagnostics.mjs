// Problem codes and the diagnostic object every command reports. docs/cli.md lists the same codes.

/** Each code and its severity. A warning fails a command only with --strict; `fatal` codes stop the command with exit 2. */
export const CODES = {
  'file.unreadable': 'error', // a Markdown file could not be read
  'parse.frontmatter': 'error', // a record's front matter is not the supported subset
  'schema.invalid': 'error', // a front-matter field breaks the record schema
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
  'lineage.status': 'error', // a lifecycle link and the status disagree
  'verification.evidence': 'error', // a claim is marked verified without the evidence its origin needs
  'classification.unknown': 'error', // the classification is not in the configured list
  'classification.inheritance': 'error', // derived content is less restricted than its source
  'classification.recipients': 'error', // recipients are named on a publishable record
  'store.unrecognised': 'warning', // a Markdown file under crap/ is not read as a record
  'store.temporary': 'warning', // a temporary file left in a type folder by an interrupted "crap new"
  'link.missing': 'error', // a relative link points at a file that does not exist
  'link.anchor': 'error', // a link's #fragment matches no heading
  'link.malformed': 'error', // a link target cannot be decoded
  'usage': 'fatal', // the command line is wrong, or names a record that cannot be chosen
  'store.missing': 'fatal', // there is no crap/ folder to check
  'config.invalid': 'fatal', // crap/config.json is not valid JSON or has values of the wrong type
  'internal': 'fatal', // an unexpected failure
};

// On these platforms the file system usually ignores case, so crap/Decisions/ on disk is crap/decisions/.
const caseInsensitive = ['win32', 'darwin'].includes(process.platform);
/** A key that compares two spellings of the same path as equal where the file system ignores case. */
export const pathKey = (p) => (caseInsensitive ? p.toLowerCase() : p);

/** The message for a file that could not be read: the system's error code, without the absolute path. */
export const unreadable = (e) => `cannot read the file: ${e?.code ?? e?.message ?? e}`;

/** One problem: { code, severity: 'error' | 'warning', file, line?, id?, message }. */
export function diagnostic(code, file, message, { line, id } = {}) {
  const severity = CODES[code];
  if (severity !== 'error' && severity !== 'warning') throw new Error(`unknown problem code "${code}"`);
  const d = { code, severity, file };
  if (line) d.line = line;
  if (typeof id === 'string' && id) d.id = id;
  d.message = message;
  return d;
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
