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

A record is a Markdown file that starts with a front-matter block between `---` lines, followed by a body with the sections its type requires.

The front matter uses a strict subset of YAML: `key: value`, `key: [a, b]`, or `key:` followed by `  - item` lines. Values are strings or lists of strings. Nested maps, multi-line strings, anchors and other YAML features MUST NOT be used. The subset keeps records readable, diffable and parseable without dependencies.

### Common fields

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | The identifier |
| `type` | yes | `decision`, `proposal`, `challenge`, `authority` or `evidence` |
| `title` | yes | 3 to 120 characters |
| `status` | yes | A status from the type's lifecycle |
| `date` | yes | `YYYY-MM-DD`, when the record was created |
| `classification` | yes | A classification from the project's configured list ([governance](governance.md)) |
| `recipients` | no | Who may receive the record when its classification is restricted |
| `refs` | no | Related records, by id. A reference does not copy content. |
| `evidence` | no | Supporting evidence records, by id. Only this field counts as support for a verified claim. |
| `derived_from` | no | Records whose content this record restates or summarises. Classification is inherited from these. |
| `supersedes`, `superseded_by` | no | Lineage: the records this one replaces, and the record that replaced it. Each side names the other. |
| `declassified_by` | no | The SIGH record that allowed a less restrictive classification than inheritance requires. It is a human decision in force ([governance](governance.md#inheritance)). |

Type-specific fields are defined in each component's document.

### Body sections

Each type requires the second-level headings listed in its document. A section that has nothing to say MUST say so ("None recorded.", "Unknown.") rather than being omitted or filled with invented content.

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
