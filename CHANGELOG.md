# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## Unreleased

First published on 20 December 2026 as [PixelQubed/crap](https://github.com/PixelQubed/crap), at commit `bed659c` ([SIGH-0014](crap/sigh/SIGH-0014-owner-publishes-crap.md)).

### Fixed

- Independent branches and concurrent writers now allocate random IDs for all five record types. Existing numeric records remain valid. Upgrade all clients and CI before writing new records. Ambiguous IDs are reported instead of silently selecting one record.
- `check`, `list` and `inspect` read the store through one loader. A record that cannot be read is no longer silently left out of `list` and `inspect`.
- `inspect` lists a record as referring to another only through reference fields. A title or name equal to the ID is no longer counted.
- An invalid `crap/config.json`, a link target that cannot be decoded and other unexpected failures no longer end in a stack trace. A `config.json` with a byte order mark is accepted.
- A wrongly typed field no longer crashes `list`.
- `check --links` reads each file once. It read each record about two and a half times.
- `crap new` stores the title exactly. `$&`, `` $` ``, `$'` and `$$` were read as replacement patterns, `{{date}}` and `{{id}}` typed in a title were replaced, and titles starting with `[` or a quote read back differently. A carriage return in a title could add a front-matter field.
- `crap new` checks the record before writing it and exits 2, creating nothing, when it would not pass `check`. It reported success for records that then failed.
- `crap new` writes through a temporary file linked into place, so no reader sees a partly written record.
- A title with no ASCII letters or digits gives `<id>.md` instead of `<id>-.md`.
- `inspect` quotes values when needed, so its output reads back as the stored values. A list item containing a comma was shown as two items.
- Output from `check`, `list` and `inspect` shows control characters, line and paragraph separators, and invisible format characters such as bidirectional controls, from records, as escapes such as `\u202e`, instead of printing them. JSON output escapes them as `\uXXXX` too.
- A misspelt option, such as `--classificaton restricted`, or an option written as `--classification=restricted`, was ignored, so `new` could write the wrong classification or take the option's value for the project folder. A title starting with `--` was dropped. See the option parsing under Changed.
- `crap new constructor` and `crap list toString` treated an object property as a record type. They now stop with a usage error and look for a project of that name, respectively.
- Title length is counted in code points, as JSON Schema counts it, so an emoji is one character.
- Verified evidence of unknown origin with no evidence cited was reported twice as `verification.evidence`. It is reported once. A `declassified_by` naming a record that does not exist is reported only as `ref.missing`, not also as `ref.type`.
- `declassified_by` naming a revoked SIGH record, an `objective` or `constraint`, or the record itself passed `check`. Each is now an error, and a superseded SIGH record is a warning ([CRAP-R24af6cc3481ae41639281539](crap/decisions/CRAP-R24af6cc3481ae41639281539-check-that-authority-evidence-and-lineage-references-mean-wh.md)).
- An accepted decision could rest on a `rejection`, and a rejected decision on an `acceptance`.
- A verified inference passed when its evidence was itself, a loop of other inferences, or only withdrawn or refuted records. It must now reach current, unrefuted, undisputed evidence of observed, documented or human-specified origin through `evidence:`. `refs:` never counts as support.
- A record could supersede itself, records could supersede each other in a loop, a successor could be of another type or not name its predecessor, and a proposed draft could retire an accepted decision.
- A confidential or personal record, and a raw `crap:redact` block, which only exports remove, passed `check` in CRAP's public repository. A store can now declare itself public, and CRAP's own store does ([CRAP-Rc37f285c1992ae1255e203f9](crap/decisions/CRAP-Rc37f285c1992ae1255e203f9-declare-public-stores-and-version-the-store-format.md)).
- `crap new` put the title of a record that may not be published into its file name, and so into Git logs and listings.
- A `config.json` that lists its own `classifications` without `public`, and gives no `publishable`, was refused with `config.invalid`, because the default `publishable`, `["public"]`, was not among them. Without `publishable`, it is now `["public"]` where the store has that classification, and otherwise empty. A `publishable` that is given must still name only configured classifications.
- An accepted decision's Decision section could be changed, by hand or by a clean merge of two branches, and `check` stayed clean, because a SIGH record named nothing. A SIGH record now names its decisions in `decides:`, and an acceptance, rejection or accepting review binds the text with a digest. A change to the Decision section is `binding.digest` ([CRAP-R764cb35cf1b7033a5c90d351](crap/decisions/CRAP-R764cb35cf1b7033a5c90d351-bind-each-acceptance-to-the-text-it-accepted.md)).
- Revoking a SIGH record failed every decision it had authorised, whatever their dates, and superseding one had no effect. Both now take effect from the date of the record that superseded or revoked it. A decision whose authority and own record are both dated earlier stands, with an `authority.ended` warning, and the ended authority's digest must still match; a decision dated on or after the end fails.
- The front matter's delimiters are lines of exactly `---`. A line of `----`, `--- ` or `---x` closed the front matter; it is now a `parse.frontmatter` error.
- A `date` must exist in the calendar: `2026-02-31` and `2026-13-01` passed. Schema patterns are matched with Unicode semantics, and each field is reported once.
- A `## Heading` inside a code fence is not counted as a required section, as it already was not for the Decision digest.

### Added

- `crap check --since <rev>` compares the store with the store at a Git revision, read with `git ls-tree` and `git show`, and reports what a check of the current files cannot see: `history.removed` (a warning), `history.store` (a warning), `history.status`, `history.decided`, `history.digest`, `history.authority`, `history.frozen`, `history.reused` and `history.publishable` (a warning). A store that is gone, moved or without its `config.json` is reported as removed, with its record count. A decision that is superseded keeps its Decision text. The fields that carry authority are frozen once set. Removal is only a warning, so a reviewer must read it. It is opt-in and is the step for a pull request in CI: `crap check --links --all --since origin/main`. With `--all` each nested store is compared at the same commit. A revision that does not resolve, a project outside Git and a shallow clone that lacks the revision stop it with `history.unavailable` and exit 2 ([docs/cli.md](docs/cli.md#checking-history), [CRAP-R5867f808fa732d247e38aaec](crap/decisions/CRAP-R5867f808fa732d247e38aaec-check-what-changed-since-a-revision-before-merging.md)).
- A `history.accepted` note lists each decision that became accepted or rejected since the revision, or was decided again, with its digest, for the reviewer. It is a new `info` severity, reported apart from the problems, never counted and never changing the exit code. `--json` carries it in `notes`.
- The specification gains the status transitions of each record type ([records](docs/spec/records.md#status-transitions)), the convention of one list entry per line with merge conflicts resolved by taking the union, and a history section ([governance](docs/spec/governance.md#history)).

### Changed

- Specification 0.2 (draft). Its changes are the random identifiers, the store format, public stores, the file-name rule, approval binding, authority over time, the front-matter grammar and fields scoped to their record type ([docs/spec/README.md](docs/spec/README.md#changes-in-02)).
- In a store of format 1, the authority of an accepted or rejected decision must name it in `decides:`, unless it is a delegation, and an acceptance, rejection or review that accepted or rejected it must carry the digest of its Decision section. Stores created by `crap init` since format 1 fail `check` until their SIGH records do; `crap accept` prints each line. In a store of format 0 these are warnings. CRAP's own SIGH records and the example project gained a `decides:` line, and nothing else.
- A revoked SIGH record without `revoked_by:` is void from the start, as every revocation was before. One whose `revoked_by:` names a later record covers decisions given before that date, with a warning.
- A proposed decision may cite a `review` as context.
- `crap new` names a record whose classification is not publishable `<id>.md`, in any store. In the default configuration that includes the template's `project`, so a new record there has no slug unless `--classification public` is given.
- `crap init` writes `"format": 1` in `config.json`, and its `README.md` says that a record that may not be published is named by its ID alone, that new `project` records are therefore named that way, and that a public repository should set `"public": true`. The README quick start says the same. The example project's `config.json` states format 1 too.
- Commands find the store the same way. With a project argument, the argument is used if it is a store, otherwise its `crap/` folder; nothing above it is searched. Without one, the nearest store is found by walking up from the current folder, as far as the repository root (the first folder with `.git`) or the file-system root. A store found by searching is a folder named `crap` that holds `config.json`, so an ordinary folder named `crap` is not taken for one. A folder named on the command line may hold only type folders, so existing stores keep working when named. Commands run in a subfolder now read the project's store. `crap new crap "Title" ./crap` and `crap new piss "Title"` no longer write to two different stores, such as `crap/` and `crap/crap/` ([CRAP-Ra45d31773169b1d6fabef0a6](crap/decisions/CRAP-Ra45d31773169b1d6fabef0a6-find-the-store-from-any-subfolder-and-create-it-only-with-cr.md)).
- `crap new` no longer creates a store. With none found it exits 2 with `store.missing` and says to run `crap init`. It still creates a missing type folder inside a store. Run `crap init` first where `new` used to create `crap/`.
- `check` reports any other store (a `crap/` folder with `config.json`) below the project folder as a `store.nested` warning, so a monorepo root check is not taken for a check of its packages. The search does not enter `node_modules` or any folder with its own `.git`. `check --all` validates the nested stores too. `npm run check` is now `check --links --all`, and the example project has a `config.json`.
- The README quick start now sets CRAP up in the reader's own project, and says that a new record is a draft that only a SIGH record of a human's own words accepts.
- `store.missing` is raised by every command that needs a store, and its message says to run `crap init`.
- `crap init` and `crap version` are in the help text.
- Every problem has a stable code, such as `ref.missing` or `authority.revoked`, and a severity, `error` or `warning`. The codes are listed in [docs/cli.md](docs/cli.md#problems-and-exit-codes). Human output shows the code after each message, and the summary counts errors and warnings separately.
- `check --json` adds `code` and `severity` to each problem, and `errors` and `warnings` counts. Paths use `/` on every platform.
- Warnings leave the exit code at 0. `--strict` makes them fail with exit 1.
- A Markdown file under `crap/` that is not read as a record, other than `crap/README.md`, is reported as a `store.unrecognised` warning. Such files were silently ignored. `.git` and `node_modules` folders are not searched.
- A Markdown file that cannot be read, such as a broken symbolic link, is a `file.unreadable` error. `check` reports it once and still reports every other problem.
- `list` and `inspect` print what they can read, report unreadable files on stderr and exit 1. They exited 0. Without a `crap/` folder they stop with exit 2, as `check` does, instead of printing nothing.
- `crap new` refuses titles that are empty, outside 3 to 120 characters, start or end with white space, or contain control characters, line or paragraph separators, invisible format characters (other than the zero-width joiner) or a relative Markdown link ([docs/cli.md](docs/cli.md#creating-records)).
- Each command accepts only its own options. An unknown option, a value for a flag and a missing value are usage errors with exit 2; they were ignored. Values can be written `--name value` or `--name=value`, and `--` ends the options, so a title can start with `-`.
- A record file may be named `<id>.md` as well as `<id>-<slug>.md`, in the specification as in `check`. The `file.name` message says so.
- New decisions have `proposed_by: []`, and new proposals and evidence have `origin: unknown`, instead of claiming an agent proposed them or an origin nobody stated.
- `crap new` uses the `project` classification only when the store lists it, and otherwise asks for `--classification`.
- `authority:` is allowed only on decisions. On any other record, even as `authority: none`, it is a `schema.invalid` error, as every field outside its record's type is.
- A successor must list its predecessor in `supersedes:`, and a record listed in `supersedes:` must name the successor in `superseded_by:`. A decision's successor must be accepted, or itself superseded.
- New problem codes: `authority.polarity`, `declassification.self`, `declassification.revoked`, `declassification.kind`, `lineage.self`, `lineage.cycle`, `lineage.type`, `lineage.mismatch`, `lineage.successor`, `evidence.self` and `verification.grounding` are errors; `declassification.superseded` and `verification.uncited`, for a proposal of observed, documented or human-specified origin marked `verified` without evidence, are warnings.
- Any failure that stops a command exits 2 with one line on stderr, `crap: <message>`. With `--json`, it prints `{ "error": { "code", "file", "message" } }`. Some of these failures exited 1 with a stack trace.

- The front matter has a grammar of CRAP's own, defined in [records](docs/spec/records.md#front-matter), in place of an unspecified subset of YAML. A value is plain, or in double quotes with `\"` and `\\` as the only escapes; a list is `[a, b]` or a run of `  - item` lines after `key:`. Single quotes, `#` comment lines, blank lines and looser spacing are no longer part of it: such a line is read as before and reported as `frontmatter.legacy`, a warning in a store of format 0 and an error from format 1, with the line rewritten in the grammar. `\"` and `\\` in double quotes are now escapes; earlier versions kept the backslashes. The store format is unchanged ([CRAP-R0aac49f9af187cd2e1f0074a](crap/decisions/CRAP-R0aac49f9af187cd2e1f0074a-define-crap-s-own-front-matter-grammar.md)).
- `crap new` and `inspect` write a value with a quote or a backslash in double quotes with escapes; they used single quotes. A value with a tab or another control character, or an empty list item, cannot be written. `inspect` shows such a value, read from an earlier record, in quotes.
- Each record type may have only the common fields and its own, which the schema lists for each type. Any other field is `schema.invalid`, naming the type, in a store of any format. CRAP's own records and the example project already kept to this.
- The templates quote their `{{id}}`, `{{title}}` and `{{date}}` placeholders.

### Added

- `crap accept <decision> [project] [--json]` prints the `decides:` line for a decision's current Decision section, for the human's own SIGH record. It reads the store and writes nothing; a test checks that its module, and every module it imports, calls nothing that writes. It refuses a decision without one Decision section with text ([CRAP-R764cb35cf1b7033a5c90d351](crap/decisions/CRAP-R764cb35cf1b7033a5c90d351-bind-each-acceptance-to-the-text-it-accepted.md)).
- SIGH fields `decides`, `revoked_by` and `revocation: void`. New problem codes: `binding.missing`, `binding.digest`, `binding.form`, `binding.target` and `authority.superseded` are errors in a store of format 1 and warnings in a store of format 0; `authority.ended` is a warning.
- `"public": true` in `crap/config.json` declares a store public. `check` then reports a record whose classification is not publishable as a `publication.classification` error. It reports a redaction marker, and any other mention of `crap:redact`, outside code as a `publication.redaction` error, in records, `crap/README.md` and any other Markdown file under the store. Only closed fences and one-line code spans count as code; an unclosed fence does not. `new` defaults to the first publishable classification and refuses any other with exit 2, writing nothing. A `public` that is not `true` or `false`, or a public store with no publishable classification, is `config.invalid`.
- `"format"` in `crap/config.json` states the store's format, a whole number; a store without it is format 0. This tool reads formats 0 and 1. `check` (including every store read with `--all`), `list`, `inspect` and `new` stop with the new fatal code `config.format` and exit 2 on a higher format: `this store uses format 2; upgrade CRAP to read it`. A format that is not a whole number of 0 or more is `config.invalid`.
- `crap init [project] [--nested]` creates `crap/` with a short `README.md`, the five type folders and, last, `config.json`, and prints its path. `crap init ./crap`, or `init` inside an empty `crap/`, makes that folder the store, not `crap/crap/`. Running it again completes a half-made store. It refuses, with the new fatal code `store.exists`, when a store already exists there, when the folder is inside a store's folder, or when a store covers the folder; `--nested` allows a separate store inside the project of another, for example a package of a monorepo, but never inside a store's folder. `--json` is supported.
- `crap --version` and `crap version` print the version from `package.json`.
- `check --all`, and the `store.nested` warning and `store.exists` fatal code.
- `crap new --by human|agent` sets `proposed_by` on a decision, and `crap new --classification <name>` chooses a configured classification.
- `crap new` warns on Windows when a record's path is longer than 259 characters.
- The `store.temporary` warning reports a temporary file left by an interrupted `crap new`.
- Specification 0.1 (draft): records, CRAP decisions, PISS proposals, SNITCH challenges, SIGH authority, evidence, information governance and progressive disclosure.
- Record schema `schemas/record.schema.json`.
- `crap` command: `check` (front matter, cross-record rules and links), `new`, `list` and `inspect`. No dependencies.
- Templates for the five record types and the four disclosure levels.
- Methodology, architecture, CLI design, harness integration and prior-art documents.
- CRAP's own founding records, and a clearly fictional example project.
- Attribution: records name the contributing agents and separate human from agent rationale. The founding brief's joint authorship is recorded ([SIGH-0011](crap/sigh/SIGH-0011-attribution-of-the-founding-brief.md)).
- Prior art: Continuum and HALOS reviewed ([EV-0004](crap/evidence/EV-0004-continuum-and-halos-review.md)).
- `SECURITY.md`; publication guards in the tests (machine paths, email addresses, licence files, line endings, exit codes).
- The public repository is `PixelQubed/crap`, in lower case. The README badge links to it, and the clone command, package metadata, schema `$id` and disclosure template use the new name.
- Voluntary funding through Ko-fi: `.github/FUNDING.yml`, a README badge and section, with no restrictions or prompts ([CRAP-0012](crap/decisions/CRAP-0012-accept-voluntary-funding-through-ko-fi-with-no-restrictions.md)).
- Licences: MIT for code, CC BY 4.0 for documentation and records, CC0 1.0 for templates, schemas and examples. The complete Creative Commons legal texts are in `LICENSES/`.
