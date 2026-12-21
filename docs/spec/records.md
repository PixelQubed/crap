# Records

## Layout

A project's records live in a `crap/` folder at its root:

```
crap/
  config.json     classifications and publication settings; marks the folder as a store
  README.md       optional: the project's disclosure entry point
  decisions/      CRAP-<key>-<slug>.md
  piss/           PISS-<key>-<slug>.md
  snitch/         SNITCH-<key>-<slug>.md
  sigh/           SIGH-<key>-<slug>.md
  evidence/       EV-<key>-<slug>.md
```

A record's file may also be named by its identifier alone, such as `EV-<key>.md`.

Folders without records MAY be omitted. A store is a folder named `crap` that holds `config.json`. Tools find it from a subfolder by looking upwards, as far as the repository root. A tool that is given a folder by name SHOULD also accept a `crap` folder that holds only type folders. See [finding the store](../cli.md#finding-the-store).

## Identifiers

An identifier consists of the type prefix, a hyphen and a key. Readers MUST accept both forms in every identifier and reference field.

- New keys use an uppercase `R` and 24 lowercase hexadecimal digits, for example `CRAP-R0123456789abcdef01234567`. Writers MUST generate 12 fresh random bytes per record using the operating system's random source. Independent branches can allocate IDs offline.
- Existing numeric keys have at least four decimal digits, for example `CRAP-0001` or `EV-0042`. Keep them unchanged, including leading zeroes.

Treat IDs as opaque, case-sensitive strings. They MUST be unique within a project and MUST NOT be reused, even after a record is superseded. A file name MUST be the identifier followed by `-`, a slug and `.md`, or the identifier followed by `.md`. Use the identifier alone when a slug would be empty, such as for a title without ASCII letters or digits, or would disclose a title that must not be published. References use the complete ID without the slug. ID order does not imply chronology.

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

## Rules across records

`crap check` enforces these:

1. **References resolve.** Every id in `refs`, `evidence`, `derived_from`, `supersedes`, `superseded_by`, `promoted_to`, `declassified_by` and `authority` names an existing record.
2. **Location matches identity.** A record is in its type's folder, and its file name is `<id>-<slug>.md` or `<id>.md`.
3. **No fabricated approval.** An `accepted` or `rejected` decision MUST name, in `authority`, a SIGH record that has not been revoked and whose kind can decide: `decision`, `acceptance`, `rejection`, `review`, `override` or `delegation`. An `accepted` decision MUST NOT name a `rejection`, and a `rejected` decision MUST NOT name an `acceptance`. A `proposed` decision MAY name in `authority` an `objective`, `constraint` or `delegation`, as context, and no other kind. Only a decision has an `authority` field.
4. **Lineage is explicit and acyclic.** A `superseded` record names `superseded_by`. Its successor is another record of the same type, and lists it in `supersedes`. A record listed in `supersedes` names its successor in `superseded_by`. No record supersedes itself, and `superseded_by` links MUST NOT form a loop. A decision's successor MUST be `accepted`, or itself `superseded` and checked in turn: a proposed draft cannot retire a decision. A `promoted` proposal names `promoted_to`, which is a decision.
5. **No silent promotion of inference.** A record whose `origin` is `inferred`, `derived` or `unknown` MUST NOT be `verified` or `partially-verified` unless it is grounded: its `evidence` leads, through `evidence` alone and without returning to the record, to an evidence record that is `current`, neither `refuted` nor `disputed`, and of `observed`, `documented` or `human-specified` origin. Every evidence record passed through on the way is also `current`, and neither `refuted` nor `disputed`. `refs` and `derived_from` never count as support. A record MUST NOT list itself in `evidence`. Evidence of `unknown` origin MUST NOT be `verified`.
6. **Classification inheritance.** A record MUST be at least as restricted as every record in its `derived_from`, unless `declassified_by` names a SIGH record. That SIGH record MUST NOT be revoked, MUST be of a kind that can decide (rule 3), and MUST NOT be the record itself.
7. **Recipients imply restriction.** A record with `recipients` MUST NOT use a publishable classification.
8. **Links resolve.** Relative Markdown links in records, and with `--links` in the whole project, point at existing files and headings.

`crap check` also warns, and fails only with `--strict`, when a record's `declassified_by` names a SIGH record that has been superseded, and when a proposal of `observed`, `documented` or `human-specified` origin is `verified` but cites no `evidence`. A proposal of any other origin in that state fails rule 5. Each rule's problem code is listed in [the CLI design](../cli.md#problems-and-exit-codes).
