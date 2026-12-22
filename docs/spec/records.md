# Records

## Layout

A project's records live in a `crap/` folder at its root:

```
crap/
  config.json     format, classifications and publication settings; marks the folder as a store
  README.md       optional: the project's disclosure entry point
  decisions/      CRAP-<key>-<slug>.md
  piss/           PISS-<key>-<slug>.md
  snitch/         SNITCH-<key>-<slug>.md
  sigh/           SIGH-<key>-<slug>.md
  evidence/       EV-<key>-<slug>.md
```

A record's file may also be named by its identifier alone, such as `EV-<key>.md`.

Folders without records MAY be omitted. A store is a folder named `crap` that holds `config.json`. Tools find it from a subfolder by looking upwards, as far as the repository root. A tool that is given a folder by name SHOULD also accept a `crap` folder that holds only type folders. See [finding the store](../cli.md#finding-the-store).

## Configuration

`config.json` is a JSON object. Every key is optional:

| Key | Value | Default | Meaning |
|---|---|---|---|
| `format` | A whole number, 0 or more | `0` | The store's format. Format 1 is the store of specification 0.2. Rules that came with a format are errors from that format, and warnings in older stores. |
| `classifications` | A non-empty list of names | The [default list](governance.md#classifications) | The classifications, least to most restrictive |
| `publishable` | A list of names from `classifications` | `["public"]` when `public` is a classification, otherwise `[]` | The classifications that may be published |
| `public` | `true` or `false` | `false` | Whether the store itself is published, for example in a public repository ([governance](governance.md#public-stores)) |

```json
{
  "format": 1,
  "classifications": ["public", "project", "research", "restricted", "confidential", "personal"],
  "publishable": ["public"],
  "public": true
}
```

A reader MUST read `format` before any other key, and MUST refuse a store whose format is higher than it supports, saying that the tool needs an upgrade. A store without `config.json` is format 0, with the defaults above. A value of the wrong type makes the store unreadable; a tool MUST NOT guess what was meant.

## Identifiers

An identifier consists of the type prefix, a hyphen and a key. Readers MUST accept both forms in every identifier and reference field.

- New keys use an uppercase `R` and 24 lowercase hexadecimal digits, for example `CRAP-R0123456789abcdef01234567`. Writers MUST generate 12 fresh random bytes per record using the operating system's random source. Independent branches can allocate IDs offline.
- Existing numeric keys have at least four decimal digits, for example `CRAP-0001` or `EV-0042`. Keep them unchanged, including leading zeroes.

Treat IDs as opaque, case-sensitive strings. They MUST be unique within a project and MUST NOT be reused, even after a record is superseded. A file name MUST be the identifier followed by `-`, a slug and `.md`, or the identifier followed by `.md`. A writer MUST use the identifier alone when the record's classification is not publishable, so that its title does not reach file names, version-control logs or listings, and SHOULD do so when the slug would be empty, such as for a title without ASCII letters or digits. References use the complete ID without the slug. ID order does not imply chronology.

A tool that can read earlier revisions MUST report an ID that names a different record than it did ([history](governance.md#history)).

Duplicate IDs invalidate the store. A reader MUST NOT select a target for an ambiguous reference. See [parallel work and recovery](../cli.md#parallel-work-and-recovery).

## Format

A record is a Markdown file, in UTF-8, that starts with front matter, followed by a body with the sections its type requires.

### Front matter

CRAP defines its own front-matter grammar. It is small, so that records stay readable, diffable and parseable without a library, and every reader reads them alike.

**Lines.** A byte order mark at the start of the file is ignored. CR LF and a lone CR are read as LF. The first line is exactly `---`, and the front matter ends at the next line that is exactly `---`. A line such as `--- ` with a space after it, `----` or `---x` is not a delimiter: front matter that starts with one, contains one or is never closed cannot be read. The body is everything after the closing line.

**Grammar.** Each line between the delimiters is one `line` below, in ABNF ([RFC 5234](https://www.rfc-editor.org/rfc/rfc5234)) over Unicode code points:

```abnf
line        = field / list-start / list-item
field       = key ":" SP value
list-start  = key ":"                       ; followed by one or more list-item lines
list-item   = SP SP "-" SP item
key         = %x61-7A *(%x61-7A / %x30-39 / "_")
value       = list / quoted / plain
item        = quoted / plain                ; not empty
list        = "[" [ entry *("," SP entry) ] "]"
entry       = quoted / list-plain           ; not empty
quoted      = DQUOTE *(qchar / "\" DQUOTE / "\\") DQUOTE
qchar       = <any vchar except DQUOTE and "\">
plain       = 1*vchar                       ; and the rules below
list-plain  = 1*vchar                       ; the same rules, and the rule for lists
vchar       = %x20-7E / %xA0-2027 / %x202A-D7FF / %xE000-FEFE / %xFF00-FFFD / %x10000-10FFFF
```

A plain value:

1. does not start or end with white space: U+0020 or another space separator (Unicode category Zs), such as U+00A0 or U+3000;
2. does not start with any of `-` `?` `:` `,` `[` `]` `{` `}` `#` `&` `*` `!` `|` `>` `'` `"` `%` `@` and `` ` ``;
3. does not end with `:`;
4. does not contain `: ` (a colon and a space) or ` #` (a space and a number sign);
5. in a list between brackets, also contains none of `,` `[` `]` `{` `}` `"` and `'`.

A value that breaks one of these rules is written in double quotes.

**Meaning.** A plain value is its text, exactly. A quoted value is the text between the quotes, where `\"` is a quote and `\\` a backslash; a backslash before anything else is not allowed. `""` is the empty text, which a list item cannot be. A list is its items, in order; `[]` is the empty list. The items of a `list-start` are the `list-item` lines that follow it, and a `list-item` follows only a `list-start` or another `list-item`. Each key appears once; a second line with the same key is an error. Values are therefore text or lists of text.

Nothing else is front matter: no single quotes, comments, blank lines, multi-line values, nested maps, anchors, aliases or tags.

**Earlier records.** Versions of CRAP before this grammar read a looser form. A line in that form is read as they read it, and reported as `frontmatter.legacy`, which is a warning in a store of format 0 and an error from format 1 ([problems](../cli.md#problems-and-exit-codes)):

- a blank line, or a line whose first character other than white space is `#`, is ignored;
- a list item is a line of white space, `-`, white space and the item;
- a field is the key, `:`, white space and the value, or the key and `:` alone, which starts a list, empty if no item follows;
- a value or item has the white space at either end removed, of any kind, such as U+00A0, and then one pair of matching outer quotes, `"` or `'`, with nothing inside them read as an escape, so `'It''s'` is `It''s`;
- a value that starts with `[` and ends with `]` is a list: the text between them is split at each comma outside a run of text between matching quotes, each part is read as a value is, and empty parts are left out. A value that starts with `[` and does not end with `]` has never been read, by earlier versions or by this one;
- the front matter ended at the first later line that starts with `---`, such as `--- ` or `----`. A record in that form cannot be read now, but `crap check --since` reads one from an earlier revision as those versions did ([history](governance.md#history)).

Every other line in the grammar is read as those versions read it, with one exception: they kept `\"` and `\\` in a double-quoted value as written, and the grammar reads them as a quote and a backslash. Such a line is in the grammar, so it is not reported. No record those versions wrote has one, since their writer used single quotes for a value with a quote or a backslash.

Such a line is rewritten in the grammar by writing its value as above. A line in neither form makes the record unreadable (`parse.frontmatter`).

**Writers.** A writer writes a value plain where the rules allow it and in double quotes otherwise, and a list between brackets or as `list-item` lines. A value with a character outside `vchar`, such as a tab or a line break, cannot be written, and neither can an empty list item. `crap new` and `crap inspect` write front matter that reads back as the same values.

*Design note, not a rule:* every front matter in this grammar is also a YAML 1.2 document that a YAML reader reads without error, with each value as the same text, so code-hosting sites can still show it as a table. A YAML reader may give some plain values another type, such as `2026-12-20` as a date or `true` as a boolean, and some older YAML readers refuse a colon inside a list item, such as `[CRAP-0001@sha256:...]`. Readers MUST use this grammar, not a YAML parser.

### Common fields

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | The identifier |
| `type` | yes | `decision`, `proposal`, `challenge`, `authority` or `evidence` |
| `title` | yes | 3 to 120 characters |
| `status` | yes | A status from the type's lifecycle |
| `date` | yes | When the record was created: a date that exists in the Gregorian calendar, as `YYYY-MM-DD`. `2026-02-31` is not one. |
| `classification` | yes | A classification from the project's configured list ([governance](governance.md)) |
| `recipients` | no | Who may receive the record when its classification is restricted |
| `refs` | no | Related records, by id. A reference does not copy content. |
| `evidence` | no | Supporting evidence records, by id. Only this field counts as support for a verified claim. |
| `derived_from` | no | Records whose content this record restates or summarises. Classification is inherited from these. |
| `supersedes`, `superseded_by` | no | Lineage: the records this one replaces, and the record that replaced it. Each side names the other. |
| `declassified_by` | no | The SIGH record that allowed a less restrictive classification than inheritance requires. It is a human decision in force ([governance](governance.md#inheritance)). |

Type-specific fields are defined in each component's document. A record has only the common fields and its own type's fields, which the schema lists for each type; any other field is an error that names the record's type (`schema.invalid`).

A reader MUST refuse a field it does not know, naming it, and MUST NOT ignore it. This is the compatibility rule for fields that a later version adds: a reader that predates a field fails on it loudly instead of misreading the record.

### Body sections

Each type requires the second-level headings listed in its document. A section that has nothing to say MUST say so ("None recorded.", "Unknown.") rather than being omitted or filled with invented content.

A section is a level-2 heading outside a code fence, found as for [the decision digest](sigh.md#the-decision-digest) (steps 1 to 3). A heading inside a fence, such as an example, is not a section, and a fence that is never closed runs to the end of the body.

## Lifecycles

| Type | Statuses |
|---|---|
| Decision (CRAP) | `proposed`, `accepted`, `rejected`, `superseded` |
| Proposal (PISS) | `open`, `accepted`, `rejected`, `deferred`, `superseded`, `promoted` |
| Challenge (SNITCH) | `open`, `resolved` |
| Authority (SIGH) | `active`, `superseded`, `revoked` |
| Evidence (EV) | `current`, `superseded`, `withdrawn` |

Records are never deleted to change history. A superseded record keeps its original content and context, and links its successor with `superseded_by`.

### Status transitions

A record's status moves forward, never back. The table lists, for each type, the statuses a status may change to. A status may also stay as it is. Any other move, such as `accepted` to `proposed`, `superseded` to `accepted`, `revoked` to `active` or `withdrawn` to `current`, is a regression. A regression is undone by a new record: a decision is reversed by a new decision that supersedes it, and a SIGH record that a human withdrew is not made `active` again.

| Type | From | May change to |
|---|---|---|
| Decision | `proposed` | `accepted`, `rejected`, `superseded` |
| | `accepted`, `rejected` | `superseded` |
| | `superseded` | nothing |
| Proposal | `open` | `accepted`, `rejected`, `deferred`, `promoted`, `superseded` |
| | `deferred` | `open`, `accepted`, `rejected`, `promoted`, `superseded` |
| | `accepted` | `promoted`, `superseded` |
| | `rejected`, `promoted` | `superseded` |
| | `superseded` | nothing |
| Challenge | `open` | `resolved` |
| | `resolved` | nothing |
| Authority | `active` | `superseded`, `revoked` |
| | `superseded` | `revoked` |
| | `revoked` | nothing |
| Evidence | `current` | `superseded`, `withdrawn` |
| | `superseded` | `withdrawn` |
| | `withdrawn` | nothing |

A snapshot of the records cannot show a regression. `crap check --since <rev>` compares them with an earlier revision and reports one ([governance](governance.md#history)).

### Lists and merges

Write each entry of a list on a line of its own, in the `key:` and `  - item` form, and each entry of a Revisions section as a line of its own, so that two branches that each add an entry change different lines. When both add to the same place, Git reports a conflict. Resolve it by taking the union: keep the lines of both sides, once each. Take the union of a `decides` list only for the entries both sides' SIGH records stand behind. After a merge, run `crap check` on the result.

## Rules across records

`crap check` enforces these:

1. **References resolve.** Every id in `refs`, `evidence`, `derived_from`, `supersedes`, `superseded_by`, `promoted_to`, `declassified_by`, `authority`, `decides` and `revoked_by` names an existing record. A `decides` entry refers to the record its ID names, without the digest.
2. **Location matches identity.** A record is in its type's folder, and its file name is `<id>-<slug>.md` or `<id>.md`.
3. **No fabricated approval.** An `accepted` or `rejected` decision MUST name, in `authority`, a SIGH record whose kind can decide: `decision`, `acceptance`, `rejection`, `review`, `override` or `delegation`. An `accepted` decision MUST NOT name a `rejection`, and a `rejected` decision MUST NOT name an `acceptance`. The SIGH record MUST name the decision back in `decides`, unless it is a delegation; an `acceptance`, `rejection` or `review` names it with the digest of its Decision section, and that digest MUST match the section while the SIGH record is `active` ([binding](sigh.md#binding-approval-to-a-decision)). The authority MUST have been in force when it was given, the later of the SIGH record's and the decision's dates: a SIGH record that was superseded or revoked on or before that date does not cover the decision, a revocation with `revocation: void` or without `revoked_by` covers nothing, and one superseded or revoked later covers it with a warning, while its digest must still match ([authority over time](sigh.md#rules)). Once the authority has ended, another `active` SIGH record dated on or after the end that decides the decision again covers it: an acceptance, rejection or review with a matching digest, or a decision or override that names it. A `proposed` decision MAY name in `authority` an `objective`, `constraint`, `delegation` or `review`, as context, and no other kind. Only a decision has an `authority` field, and only a SIGH record has `decides`, `revoked_by` and `revocation`. The last two need status `revoked`.
4. **Lineage is explicit and acyclic.** A `superseded` record names `superseded_by`. Its successor is another record of the same type, and lists it in `supersedes`. A record listed in `supersedes` names its successor in `superseded_by`. No record supersedes itself, and `superseded_by` links MUST NOT form a loop. A decision's successor MUST be `accepted`, or itself `superseded` and checked in turn: a proposed draft cannot retire a decision. A `promoted` proposal names `promoted_to`, which is a decision.
5. **No silent promotion of inference.** A record whose `origin` is `inferred`, `derived` or `unknown` MUST NOT be `verified` or `partially-verified` unless it is grounded: its `evidence` leads, through `evidence` alone and without returning to the record, to an evidence record that is `current`, neither `refuted` nor `disputed`, and of `observed`, `documented` or `human-specified` origin. Every evidence record passed through on the way is also `current`, and neither `refuted` nor `disputed`. `refs` and `derived_from` never count as support. A record MUST NOT list itself in `evidence`. Evidence of `unknown` origin MUST NOT be `verified`.
6. **Classification inheritance.** A record MUST be at least as restricted as every record in its `derived_from`, unless `declassified_by` names a SIGH record. That SIGH record MUST NOT be revoked, whatever the date of its revocation, MUST be of a kind that can decide (rule 3), and MUST NOT be the record itself.
7. **Recipients imply restriction.** A record with `recipients` MUST NOT use a publishable classification.
8. **Links resolve.** Relative Markdown links in records, and with `--links` in the whole project, point at existing files and headings.
9. **A public store holds only what may be published.** In a store whose `config.json` has `"public": true`, every record's classification MUST be publishable, and a record's body and every other Markdown file in the store MUST NOT hold a redaction marker, or any other occurrence of `crap:redact`, outside code ([governance](governance.md#public-stores)).

`crap check --since <rev>` adds rules that compare the store with an earlier revision of itself. They are opt-in, and are described under [history](governance.md#history).

`crap check` also warns, and fails only with `--strict`, when a decision's authority was superseded or revoked after it was given, when a record's `declassified_by` names a SIGH record that has been superseded, and when a proposal of `observed`, `documented` or `human-specified` origin is `verified` but cites no `evidence`. A proposal of any other origin in that state fails rule 5. In a store of format 0, the parts of rule 3 that came with format 1, the binding and authority already superseded when it was given, are warnings. Each rule's problem code is listed in [the CLI design](../cli.md#problems-and-exit-codes).
