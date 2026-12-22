# Command-line design

The maintainer's preferred user-facing syntax is verb-first (`check crap`). Because a verb-first form needs shell functions named after common verbs, it is offered as an optional, opt-in shell integration that never shadows an existing command ([PISS-0002](../crap/piss/PISS-0002-opt-in-verb-first-shell-integration.md)). Underneath it, and in scripts, CI and documentation, the tool is a conventional namespaced command, `crap <verb>`. The CLI implements the specification; it does not define the methodology.

## The namespaced CLI

| Command | Status | Behaviour |
|---|---|---|
| `crap check [project] [--links] [--all] [--since <rev>] [--json] [--strict]` | implemented | Validate front matter, rules across records and links, and in a [public store](#public-stores) that every record may be published. Reports any other store below the project as a `store.nested` warning, or with `--all` checks them too. With `--since <rev>`, also compares the records with those at a Git revision ([checking history](#checking-history)). Exit 0 when clean or with warnings only, 1 when errors are found (or warnings, with `--strict`), 2 when it cannot run. |
| `crap new <crap\|piss\|snitch\|sigh\|evidence> "<title>" [project] [--classification <name>] [--by human\|agent]` | implemented | Create a record with a fresh random ID and print its path. Never overwrites a file, and never creates a store: it stops when there is none. A record that may not be published is named by its ID alone. See [creating records](#creating-records). |
| `crap list [type] [project] [--status s]` | implemented | One line per record. Files that cannot be read and warnings are reported on stderr. Exits 1 when a file cannot be read, or on warnings with `--strict`, and 2 when there is no store. |
| `crap inspect <id> [project]` | implemented | One record's front matter, and which records refer to it through reference fields. Files that cannot be read and warnings are reported on stderr. Exits 1 when a file cannot be read, or on warnings with `--strict`, and 2 when there is no store or no such record. |
| `crap accept <decision> [project] [--json]` | implemented | Print the `decides` line that binds a SIGH acceptance, rejection or review to the decision's current Decision section, for the human's own record. Writes nothing. See [accepting a decision](#accepting-a-decision). |
| `crap init [project] [--nested] [--json]` | implemented | Create the store, `<project>/crap/`, with `config.json`, a short `README.md` and the five type folders, and print its path. Refuses with exit 2 when a store already covers the folder. See [finding the store](#finding-the-store). |
| `crap version` | implemented | Print the version from `package.json`. `crap --version` is the same. With `--json`, prints `{ "version": "<version>" }`. |
| `crap validate` | planned | The full check for CI: `check --links` plus commit existence for EV `commits`, with JSON output |
| `crap inspect <id> --origin` | planned | The record's evidence chain: each claim's origin and verification state |
| `crap collect` | planned | Propose draft EV records from check results (test reports, gate output). Never sets `verified` itself. |
| `crap analyse` | planned | Report open PISS, unresolved SNITCH, decisions without evidence, stale or superseded references |
| `crap consolidate` | planned | Regenerate level 3 and level 4 indexes from the records. Never rewrites a record. |
| `crap export [--public \| --for <recipient>] --to <dir>` | planned | Write a disclosure bundle filtered by classification and recipients, with redactions applied |
| `crap archive` | planned | Move superseded and withdrawn records to `crap/archive/` with their ids and links intact. Non-destructive and reversible. |
| `crap evacuate --to <path>` | planned | Relocate the whole record store: see below |
| `crap review piss <id>`, `crap promote piss <id>` | planned | Mark a proposal reviewed; create a decision draft from a proposal and set `promoted_to` once the decision exists |

`crap inspect piss`, `crap inspect snitch` and `crap inspect sigh` are `crap list` filtered by type.

### Finding the store

A store is a folder named `crap` that holds `config.json`, which `crap init` writes ([layout](spec/records.md#layout)). A search never takes any other folder for a store, so an ordinary folder that happens to be named `crap` and holds notes in `decisions/` is left alone. When a folder is named on the command line, a `crap/` folder that holds only type folders (the specification lets `config.json` and empty type folders be omitted) is accepted as well, so stores made without `init` keep working. `check`, `new`, `list`, `inspect` and `accept` find the store the same way:

- **With a `[project]` argument,** the argument itself if it is a store, otherwise `<project>/crap` if that is a store. It never looks above the argument. `crap new crap "Title" ./crap` and `crap new crap "Title" .` therefore write to the same store. In `crap list crap`, `crap` is the decision type; `crap list ./crap` names the folder.
- **Without one,** the nearest store found by walking up from the current folder. In each folder, the folder itself is used if it is a store, then its `crap/` folder. The walk stops at the first folder that contains `.git` (a folder or a file), after checking it, and at the file-system root when there is no repository. A store above the repository root is never used, and a command run in a subfolder, such as `docs/`, reads the project's own store.
- **When there is none,** the command stops with `store.missing` and exit 2, and tells you to run `crap init`. **No command other than `init` creates a store.** `new` creates a missing type folder, such as `piss/` in a store that has only `decisions/`, but never `crap/` itself.

`check --links` checks the links of every Markdown file in the store's parent folder, the project.

`crap init [project]` does not walk upwards to choose a folder. It creates the store in `<project>/crap/` (the current folder when no project is given), with `README.md` (a short note on what the folder is), the five type folders and, last, `config.json` with `"format": 1`, the default classifications and `public` as the only publishable one. The store is not public until `"public": true` is added. When the folder named is itself called `crap` and has no `config.json`, such as `crap init ./crap` or `crap init` run inside an empty `crap/`, the store is that folder, not `crap/crap/`. `init` creates only what is missing and never overwrites a file. Because `config.json` is written last, a `crap/` folder that has none is not yet a store, and running `init` again completes it. It refuses with `store.exists` and exit 2:

- when a store already exists at the folder or at `<project>/crap`;
- when the folder is inside a store's own folder, such as `crap/decisions`, even with `--nested`;
- when a store found by walking up from the folder, in a parent folder as far as the repository root, already covers it. `--nested` allows a separate store inside the project of another, for example one package of a monorepo.

With `--json` it prints `{ "store": "crap", "created": ["crap/config.json", ...] }`.

`check` reads one store. When other stores exist below the project folder, it reports each as a `store.nested` warning, so a monorepo's root check cannot be mistaken for a check of its packages. Only a folder named `crap` with a `config.json` counts, and the search does not enter `.git`, `node_modules` or any folder below the project that has its own `.git`, such as a submodule, another repository or a worktree. Check a package with `crap check packages/a`, or from inside it, or check every store at once with `check --all`. `--all` validates each nested store found, as `check` does the first, and reports every store's problems together, with paths relative to the current folder. It gives no `store.nested` warning for a store it checked, and counts the records of all of them. With `--links` the links of every Markdown file in the project are checked once.

### Store format

`crap/config.json` states the store's format as `"format": <n>`, a whole number. A store without it is format 0. This tool reads formats 0 and 1, and `crap init` writes `"format": 1`. Format 1 is the store of [specification 0.2](spec/README.md#changes-in-02), with random identifiers, approval binding and the front-matter grammar. The rules that came with format 1 are errors in a store of format 1 and warnings in a store of format 0; the [code table](#problems-and-exit-codes) says which. Every command that reads or writes a store, `check` (with `--all`, every store it reads), `new`, `list`, `inspect` and `accept`, stops with `config.format` and exit 2 when the format is higher, before it reads or writes a record: `this store uses format 2; upgrade CRAP to read it`. A `format` that is not a whole number of 0 or more is `config.invalid`.

### Public stores

A store whose `config.json` has `"public": true` is public: everything in it is published as it stands, for example in a public repository ([governance](spec/governance.md#public-stores)). In a public store:

- `check` reports each record whose classification is not in `publishable` as a `publication.classification` error;
- `check` reports each redaction block as a `publication.redaction` error, because redaction applies only to exports. It reads each record's body, `crap/README.md` and every other Markdown file under the store, such as those reported as `store.unrecognised`. A marker is an HTML comment, `<!-- crap:redact -->` or `<!-- /crap:redact -->`, in any case and with any spacing inside the comment. A block is reported at its opening marker, and a closing marker with no block open is reported too;
- `check` also reports, as `publication.redaction`, every other occurrence of the text `crap:redact`, in any case, outside code: in a comment with other words, after a backslash, in plain text. Each is reported once, at its line;
- only closed fenced code blocks and one-line code spans are code. Where the Markdown is unclear the check reports: a fence that is never closed is not code; a fence counts only when it starts a line with at most three spaces before it, so a marker in a fence inside a block quote or an indented list item is reported; a code span counts only when it opens and closes on one line; and a line that starts with `<` and a letter, `/`, `!` or `?` is taken to start an HTML block, which runs to the next blank line, where code spans and backslash escapes do not apply. To show a marker in a public store, put it in a closed fence or in inline code on one line;
- `new` defaults to the first publishable classification, and refuses any other with exit 2.

`public` is `true` or `false`; anything else is `config.invalid`, and so is a public store with no publishable classification. When `publishable` is not given, it is `["public"]` if the store has a `public` classification, and otherwise empty. When it is given, each entry must be one of `classifications`, or the store is `config.invalid`. CRAP's own store is public. `check` reads the files as they are now. Earlier commits stay readable in the repository's history, so a store that becomes public, or a record that was fixed, can still publish what an earlier commit held. A check that guards a push must check each outgoing commit, not only the last.

### Checking history

`check` reads the files as they are now, so it cannot see what changed: a record deleted, a status moved backwards, an accepted decision's text rewritten together with the SIGH record that approved it, an ID given to another record, or `publishable` widened. `check --since <rev>` compares the store with the store at the revision `<rev>`, any name Git resolves to a commit. It is opt-in, and it is the step for a pull request in CI, against the branch the pull request will merge into:

```sh
crap check --links --all --since origin/main
```

It lists the files at the revision with `git ls-tree -r --name-only -z`, reads the record files in one `git cat-file --batch` process, and finds the repository and resolves `<rev>` to one commit with `git rev-parse`. It parses the earlier records with the parser that reads the current files; a record that the [grammar](spec/records.md#front-matter) cannot read is read as earlier versions of CRAP read it, and a file that neither reads is a `history.unreadable` warning, never left out silently. It reports the differences below. It writes nothing, installs no hook and needs no merge driver. Git is started from the tool's own folder with `-C`, never from the project, and the variables that choose a repository, such as `GIT_DIR`, are not passed to it. Each store is compared with the store at the same path at the commit. With `--all`, every nested store is compared too; a store that did not exist at the revision gets a `history.store` warning, and its accepted decisions are listed. A store at the revision that is gone now, deleted, moved or without its `config.json`, is one `history.removed` warning that names it and its record count, and its records are compared with the records of the same ID in the other stores, so a store that moved with its records is compared, not lost. Without `--all`, that is reported only when the main store did not exist at the revision, which is what a move looks like. Only stores below the project folder are seen. Reading the records costs one Git process, and 2,000 records take a little over a second more than a check without `--since`.

**`history.removed`, `history.store` and `history.unreadable` are warnings, so they do not fail the step.** A removal can be deliberate, so the tool leaves the judgement to the reviewer: read those warnings in the output of the pull request's check, and do not add `--strict` to hide them. The comparison is with one revision. A record removed in one pull request and created again in another, after the first merged, is not seen by the second; this is why the warnings must be read when they appear.

| Code | Severity | Reported when |
|---|---|---|
| `history.removed` | warning | A record at `<rev>` is gone. A rename that keeps the ID is not a removal. The message names the ID and the old path. For a store that is gone, the message names the store and its record count. |
| `history.store` | warning | There was no store at this path at `<rev>`, so nothing was compared. |
| `history.unreadable` | warning | A record file at `<rev>` cannot be read, by this version or by earlier ones, so it was not compared. A SIGH record at the same path now is not taken for one added since. |
| `history.status` | error | A record's status moved to one that its type does not allow from the old one ([the transitions](spec/records.md#status-transitions)). |
| `history.decided` | error | A decision that was accepted, rejected or superseded at `<rev>` has another Decision digest, whatever its status is now, and no SIGH record added since `<rev>` decides the new text. |
| `history.digest` | error | A SIGH record that existed at `<rev>` has another `kind`, Statement or `decides` list. Adding a `decides` list to a record that had none is allowed when it only records what the decisions' `authority` already named ([the exception](spec/governance.md#history)). |
| `history.frozen` | error | A field that carries authority changed after it was set: `by`, `date`, `revocation`, `revoked_by` or `superseded_by` of a SIGH record, the Scope of a delegation, or the `date` of a decision. A value going from absent to set is not a change. |
| `history.authority` | error | The `authority` of an accepted, rejected or superseded decision names another record, or none. A decision decided again names the new SIGH record in its Revisions section, and `authority` stays. |
| `history.reused` | error | An ID that existed at `<rev>` names a record of another type, or one with another `date` and a title that shares no word of three letters or more with the old one ([the rule](spec/governance.md#history)). |
| `history.publishable` | warning | `publishable` gained a classification, or `public` went from `true` to `false`. |
| `history.accepted` | info | A decision is accepted or rejected now and was not at `<rev>`, or was decided again. A note for the reviewer, with the decision's digest. |

A `history.accepted` note is not a problem: it is not counted, and it never changes the exit code. In human output the notes follow the summary, under `decided since <rev>:`. With `--json`, `check` adds `since`, the revision as given, and `notes`, a list of the notes in the form of a problem, with `status` and `digest`.

`--since` stops with `history.unavailable` and exit 2, and a one-line message, when the project is not in a Git repository, when `<rev>` is not a commit there, when the clone is shallow and lacks `<rev>`, and when a store is in another Git repository than its project, such as a submodule; check that store as a project of its own. In CI, fetch enough history first, for example `git fetch --deepen=<n>` or `git fetch --unshallow`, or check out with full history.

### Problems and exit codes

`check`, `list` and `inspect` find and read the store the same way. Every problem has a stable code and a severity:

- An **error** makes the command exit 1.
- A **warning** leaves the exit code at 0, unless `--strict` is given. Warnings report rules that need judgement, and rules that came with a later store format than the store's own.
- An **info** note, `history.accepted`, is for the reader. It is reported apart from the problems, and never changes the exit code, even with `--strict`.
- A failure that stops the command exits 2, with one line on stderr (`crap: <message>`) and no stack trace.

`list` and `inspect` print what they can read. They report unreadable files and warnings on stderr, and exit 1 when any file could not be read, or when there are warnings and `--strict` is given.

Each command accepts only its own options: `check` takes `--links`, `--all` and `--since <rev>`, `init` takes `--nested`, `new` takes `--by` and `--classification`, `list` takes `--status`, and every command takes `--json`. All but `init` and `version` take `--strict`. A value is given as `--status accepted` or `--status=accepted`. An unknown or misspelt option, a value for an option that takes none, and a missing value stop the command with a `usage` error and exit 2. Arguments after `--` are never read as options, so a title that starts with `-` is written `crap new crap -- "-x title"`.

Output from every command shows control characters, line and paragraph separators, and invisible format characters such as bidirectional controls, from records, as escapes such as `\u202e`, so a record cannot change what the terminal displays. JSON output escapes the same characters as `\uXXXX` inside strings, which parse to the original text.

Human output shows each problem as `<file>[:<line>]  [warning: ]<message> [<code>]`, followed by a summary that counts errors and warnings separately. With `--json`, `check` prints:

```json
{
 "records": 2,
 "problems": [{ "code": "ref.missing", "severity": "error", "file": "crap/evidence/EV-0001-x.md", "id": "EV-0001", "message": "refs: PISS-0404 does not exist" }],
 "errors": 1,
 "warnings": 0
}
```

`file` is relative to the current folder and uses `/` on every platform. `line` is present for link problems, and `id` when the record's id is known. When the command cannot run, any command given `--json` prints `{ "error": { "code", "file"?, "message" } }` and exits 2.

| Code | Severity | Meaning |
|---|---|---|
| `file.unreadable` | error | A Markdown file could not be read, for example a broken symbolic link or a file without read permission |
| `parse.frontmatter` | error | A record's front matter cannot be read: it is in neither the [grammar](spec/records.md#front-matter) nor the looser form earlier versions read, or its delimiters are not lines of exactly `---` |
| `frontmatter.legacy` | error | A front-matter line is in the looser form earlier versions read, such as a single-quoted value, a `#` comment line or a blank line, and is read as they read it. The message gives the line in the grammar. A warning in a store of format 0. |
| `schema.invalid` | error | A front-matter field breaks the record schema: a value of the wrong form, a date that is not in the calendar, or a field that the record's type does not have, which the message names. Reported once per field. |
| `id.duplicate` | error | More than one record has the same ID |
| `id.folder` | error | The ID prefix or the `type` does not match the record's folder |
| `file.name` | error | The file name is neither `<id>-<slug>.md` nor `<id>.md` |
| `section.missing` | error | A required body section is missing. A heading inside a code fence is not a section. |
| `ref.missing` | error | A reference names a record that does not exist |
| `ref.ambiguous` | error | A reference names an ID that more than one record has |
| `ref.type` | error | A reference names a record of the wrong type |
| `authority.missing` | error | An accepted or rejected decision names no authority record |
| `authority.revoked` | error | A decision's authority record was revoked as void (`revocation: void`); or without a `revoked_by`, or by a record whose date is not known, so the date of the revocation is not known; or on or before the later of its own date and the decision's date, or when either of those is not known. Not reported when another active SIGH record decided the decision again after the revocation. |
| `authority.superseded` | error | A decision's authority record was superseded on or before the later of its own date and the decision's date, or when a date is not known, and no other active SIGH record decided the decision again after it. A warning in a store of format 0. |
| `authority.ended` | warning | A decision's authority record was superseded or revoked after both its own date and the decision's date. The decision stands; new decisions cite the authority in force. |
| `authority.kind` | error | The authority record's kind cannot decide, or cannot be cited by a proposed decision, which may cite an `objective`, `constraint`, `delegation` or `review` |
| `authority.polarity` | error | An accepted decision names a `rejection`, or a rejected decision an `acceptance` |
| `binding.missing` | error | A decision's authority record does not name it in `decides`. A delegation need not. A warning in a store of format 0. |
| `binding.digest` | error | The digest in an active acceptance, rejection or review, or in a decision's own authority after it was superseded or revoked, does not match the decision's current Decision section; or the decision has no Decision section, an empty one, or another heading that reads as one. Reported on the decision, with both digests. A warning in a store of format 0. |
| `binding.form` | error | `decides` on a record that is not a SIGH record, or on an `objective` or `constraint`; an acceptance or rejection entry without a digest, or the entry of a review that accepted or rejected the decision; a digest on a `decision`, `override` or `delegation`; or the same decision named twice. A warning in a store of format 0. |
| `binding.target` | error | A `decides` entry names a record that is not a decision. A warning in a store of format 0. |
| `declassification.self` | error | A record names itself in `declassified_by` |
| `declassification.revoked` | error | The SIGH record named in `declassified_by` was revoked |
| `declassification.kind` | error | The SIGH record named in `declassified_by` is an `objective` or `constraint`, which cannot decide |
| `declassification.superseded` | warning | The SIGH record named in `declassified_by` was superseded. Cite the authority in force. |
| `lineage.status` | error | A lifecycle link and the status disagree |
| `lineage.self` | error | A record names itself in `supersedes` or `superseded_by` |
| `lineage.cycle` | error | `superseded_by` links form a loop. The message lists the loop's IDs. |
| `lineage.type` | error | A record is superseded by, or supersedes, a record of another type |
| `lineage.mismatch` | error | A record's `superseded_by` names a successor whose `supersedes` does not list it, or the reverse |
| `lineage.successor` | error | A decision is superseded by a decision that is neither `accepted` nor itself `superseded` |
| `verification.evidence` | error | A claim is marked verified without the evidence its origin needs |
| `evidence.self` | error | A record lists itself in `evidence` |
| `verification.grounding` | error | A `verified` or `partially-verified` claim of `inferred`, `derived` or `unknown` origin has evidence that leads to no current, unrefuted, undisputed evidence of `observed`, `documented` or `human-specified` origin |
| `verification.uncited` | warning | A proposal of `observed`, `documented` or `human-specified` origin is marked `verified` but cites no `evidence`. For other origins this is a `verification.evidence` error. |
| `classification.unknown` | error | The classification is not in the configured list |
| `classification.inheritance` | error | Derived content is less restricted than its source |
| `classification.recipients` | error | Recipients are named on a publishable record |
| `publication.classification` | error | The store is public and the record's classification is not publishable. See [public stores](#public-stores). |
| `publication.redaction` | error | The store is public, and a record's body, `crap/README.md` or another Markdown file under the store has a redaction marker, or another mention of `crap:redact`, outside code. A block is reported at its opening marker, a closing marker with no block open at that marker, and each other mention at its line. |
| `store.unrecognised` | warning | A Markdown file under `crap/` is not read as a record: it is outside the five type folders, in a subfolder, or not named `.md` in lower case. `crap/README.md` is exempt. |
| `store.temporary` | warning | A type folder holds a temporary file, `.<id>.tmp-<hex>`, left by an interrupted `crap new`. Delete it once no command is running. |
| `store.nested` | warning | Another store was found below the project folder, and this check did not read it. The message names its path and the command that checks it. `check --all` reads it, and then gives no warning. |
| `link.missing` | error | A relative link points at a file that does not exist |
| `link.anchor` | error | A link's `#fragment` matches no heading |
| `link.malformed` | error | A link target cannot be decoded |
| `history.removed` | warning | With `--since`: a record, or a whole store, at the revision is gone. See [checking history](#checking-history). |
| `history.store` | warning | With `--since`: there was no store at this path at the revision, so nothing was compared |
| `history.unreadable` | warning | With `--since`: a record file at the revision cannot be read, by this version or by earlier ones, so it was not compared |
| `history.frozen` | error | With `--since`: a field that carries authority, or a delegation's Scope, changed after it was set |
| `history.status` | error | With `--since`: a status moved to one its type does not allow from the old one |
| `history.decided` | error | With `--since`: the Decision text of a decision that was accepted, rejected or superseded changed and no SIGH record added since decides it |
| `history.digest` | error | With `--since`: a SIGH record that existed at the revision has another kind, Statement or `decides` list |
| `history.authority` | error | With `--since`: the `authority` of an accepted, rejected or superseded decision was replaced |
| `history.reused` | error | With `--since`: an ID that existed at the revision names a different record |
| `history.publishable` | warning | With `--since`: `publishable` gained a classification, or `public` went from true to false |
| `history.accepted` | info | With `--since`: a decision became accepted or rejected, or was decided again. A note, outside the counts and the exit code. |
| `usage` | fatal | The command line is wrong, or names a record that does not exist or cannot be chosen |
| `store.missing` | fatal | There is no store to read, found as described in [finding the store](#finding-the-store). Run `crap init` to create one. |
| `store.exists` | fatal | `crap init` was run where a store already exists, inside a store's folder or in a folder that a store covers (without `--nested`), or `crap/` is not a folder |
| `config.invalid` | fatal | `crap/config.json` is not valid JSON, or has values of the wrong type, such as a `format` that is not a whole number of 0 or more, a `public` that is not `true` or `false`, or a public store with no publishable classification |
| `config.format` | fatal | `crap/config.json` states a store format newer than this tool reads. The message is `this store uses format <n>; upgrade CRAP to read it`. See [store format](#store-format). |
| `history.unavailable` | fatal | `--since` cannot read the history: the project is not in a Git repository, the revision is not a commit there, or the clone is shallow and lacks it, or a store is in another repository than its project, such as a submodule |
| `internal` | fatal | An unexpected failure |

Reference fields are `refs`, `evidence`, `derived_from`, `supersedes`, `superseded_by`, `promoted_to`, `declassified_by`, `authority` (except `none`), `decides` (the ID before any `@`) and `revoked_by`. Only these count as references in `check` and `inspect`.

### Accepting a decision

An acceptance is the human's act, recorded in their own words in a SIGH record. `crap accept <decision>` helps write that record without typing a digest: it prints the `decides` line for the decision's current Decision section, such as

```text
decides: [CRAP-0007@sha256:a7dade784740fb571edca74c9ce4a3e78a37e06dcccb22c3185a896d041e511d]
```

on stdout, and on stderr a reminder that the line goes in the SIGH acceptance, rejection or review that quotes the human, and that a `decision`, `override` or `delegation` names the decision by its ID alone. With `--json` it prints `{ "id", "digest", "decides", "line", "note" }` and nothing on stderr. The digest is the one `check` computes ([the decision digest](spec/sigh.md#the-decision-digest)). A record that is not a decision, or a decision without one `## Decision` section with text, or with another heading that reads as one, stops it with a `usage` error and exit 2.

`accept` never writes a file. It reads the store through the same loader as `check`, and prints through `lib/accept.mjs`; neither, nor any module they import, calls a function that writes, and a test checks that. It does not change the decision's status or `authority`; the person who records the acceptance does.

After a change to an accepted Decision section, `check` reports `binding.digest` with the accepted digest and the current one. Either restore the text, or have the human decide the new text: a new SIGH record, with the line `accept` prints for the new text, that supersedes the first, and an entry in the decision's Revisions section. `authority` keeps naming the first record.

### Creating records

`crap new` fills in the type's template from `templates/`, checks the result and only then writes it. When the input cannot make a valid record, it exits 2 with the reason and creates nothing.

- **Title.** The title is stored exactly as given. It is 3 to 120 characters long, counted in Unicode code points, and does not start or end with white space. It cannot contain control characters (U+0000 to U+001F, including tab, line feed and carriage return, U+007F, and U+0080 to U+009F), the line and paragraph separators U+2028 and U+2029, or format characters (Unicode general category Cf), such as the bidirectional controls and marks, zero-width spaces, the byte order mark, the soft hyphen and tag characters. The zero-width joiner U+200D is allowed, because emoji sequences use it. It cannot contain a relative Markdown link, because the title is also the record's heading. Text such as `$&` or `{{date}}` is kept literally, and the title is quoted in the front matter when it would otherwise read back differently.
- **Check before writing.** The rendered record is read back and must give the same values. It must pass the rules of `crap check` that apply to one record on its own: the schema, its folder, its file name, its classification and its sections.
- **Classification.** `--classification <name>` sets it, and must be in the store's configured list. Without it, a public store uses its first publishable classification, and any other store uses the template's `project` if the store lists it. Otherwise `new` stops and asks for `--classification`; it never chooses another class. In a public store, a classification that is not publishable stops `new` with a `usage` error, exit 2 and nothing written.
- **Defaults.** A new decision has `proposed_by: []`, and a new proposal or evidence record has `origin: unknown`, so a record does not claim an author or an observation that nobody stated. `--by human` or `--by agent` sets `proposed_by` on a decision. Other types refuse `--by`.
- **File name.** `<id>-<slug>.md`, where the slug is the title in lower-case ASCII letters and digits, at most 60 characters. When the classification is not publishable, the file is `<id>.md`, in any store, so that a title that may not be published does not reach file names, Git logs or listings. The template's `project` is not publishable in the default configuration, so a new record there is `<id>.md` unless `--classification public` is given. When the title has no ASCII letters or digits, such as a title in Chinese or Japanese, the file is `<id>.md` too.
- **Writing.** The record is written to a temporary file, `.<id>.tmp-<hex>`, in the type folder, then linked to its name. Readers never see a partly written record, and an existing file is never replaced. Where the file system has no hard links, the temporary file is renamed instead, after checking that the name is free; another writer could take the name between the check and the rename, which the random ID makes very unlikely. An interrupted `new` can leave the temporary file behind, which `check` reports as `store.temporary`. If the temporary file cannot be removed after the record is in place, `new` still succeeds and warns on stderr.
- **Long paths.** On Windows, `new` warns on stderr when the record's full path is longer than 259 characters, which some tools cannot open. It still creates the record and exits 0.

### Parallel work and recovery

Upgrade all writers, readers and CI together before creating new records. Older tools only understand numeric IDs. Existing files and references need no migration. Read the ID from the created file instead of predicting it from the branch or record count.

Each lane can create records independently, even with identical titles. Run `crap check --links` on the merged tree, and `crap check --links --all --since <the branch it merges into>` on a pull request ([checking history](#checking-history)). Changes to an existing shared file, including a hand-written index, still need normal Git conflict resolution. Two branches that each add a line to the same list, such as `refs` or `decides`, or to the same Revisions section, conflict in Git, which reports it. Write each list entry and each Revisions entry on a line of its own ([records](spec/records.md#lists-and-merges)), and resolve the conflict by keeping both sides' lines.

If older branches already allocated the same ID, `check` reports the duplicate and `inspect` refuses to choose a record. Use the original branch histories to establish which references belong together. Keep the published record stable. On the other branch, use `crap new` to allocate a fresh ID, transfer the original content and metadata, update that branch's references and Markdown links, and retire the conflicting draft before merging. Never replace the shared ID across the whole tree. If the intended target is unclear, ask the authors before changing it.

### `evacuate`: safe relocation

`crap evacuate --to <path>` copies the store to the destination, verifies every file by checksum, writes a manifest, and leaves a pointer README in place of the original. The original is kept in `crap.evacuated-<date>/`. Nothing is permanently deleted; removing the kept copy is a separate, manual act. Without `--to` it does nothing and explains why.

### Destructive operations

No command deletes records. Commands that move files (`archive`, `evacuate`) are explicit, confined to the `crap/` folder they were given, write a manifest, and can be reversed from it.

## Optional verb-first shell integration

| Verb-first | Runs |
|---|---|
| `init crap` | `crap init` |
| `check crap` / `check crap --deep` | `crap check` / `crap validate` |
| `inspect crap <id>` / `inspect crap --origin <id>` | `crap inspect <id>` / with `--origin` |
| `collect crap`, `analyse crap`, `validate crap`, `consolidate crap` | the same verb |
| `export crap --public` | `crap export --public` |
| `archive crap`, `evacuate crap --to <path>` | the same verb |
| `inspect piss`, `review piss <id>`, `promote piss <id>` | `crap inspect piss`, `crap review piss`, `crap promote piss` |
| `inspect snitch`, `inspect sigh` | `crap inspect snitch`, `crap inspect sigh` |

### Feasibility

The verb-first form needs a shell function per verb, named after the verb. Defining `check` or `export` globally would hijack common names, so the integration follows these rules:

1. **Opt in, per session.** PowerShell: `Import-Module Crap.VerbFirst`, removed with `Remove-Module`. POSIX shells: `source crap-verbs.sh`, removed with `crap_verbs_off`. Nothing is added to a profile unless the user adds it.
2. **Never shadow.** At load time each verb is checked first (`Get-Command <verb>` in PowerShell, `type -t <verb>` in POSIX shells). If anything already has that name (alias, function, cmdlet, builtin or program), that verb is skipped and reported. Aliases are never overwritten.
3. **Known collisions.** `export` is a builtin in POSIX shells, so `export crap` is never offered there; use `crap export`. In PowerShell, `export` is not a built-in command name, but it is still checked at load time.
4. **Nouns only.** A verb function acts only when its first argument is `crap`, `piss`, `snitch` or `sigh`. With anything else it prints the `crap` form and does nothing, since it never forwards to another command.
5. **No cmd.exe macros.** Command Prompt has no safe scoped mechanism, so use `crap <verb>` there.

Verdict: feasible as an opt-in convenience with the rules above. The namespaced CLI is the supported interface in scripts, CI and documentation.
