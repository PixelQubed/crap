# Records

## Layout

A project's records live in a `crap/` folder at its root:

```
crap/
  config.json     optional: classifications and publication settings
  README.md       optional: the project's disclosure entry point
  decisions/      CRAP-nnnn-<slug>.md
  piss/           PISS-nnnn-<slug>.md
  snitch/         SNITCH-nnnn-<slug>.md
  sigh/           SIGH-nnnn-<slug>.md
  evidence/       EV-nnnn-<slug>.md
```

Folders without records MAY be omitted.

## Identifiers

An identifier is a prefix and a number of at least four digits: `CRAP-0001`, `PISS-0012`, `SNITCH-0003`, `SIGH-0001`, `EV-0042`. Identifiers MUST be unique within a project and MUST NOT be reused, even after a record is superseded. A file name MUST start with its identifier followed by `-`.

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
| `evidence` | no | Supporting evidence records, by id |
| `derived_from` | no | Records whose content this record restates or summarises. Classification is inherited from these. |
| `supersedes`, `superseded_by` | no | Lineage |
| `declassified_by` | no | The SIGH record that allowed a less restrictive classification than inheritance requires |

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
2. **Location matches identity.** A record is in its type's folder, and its file name starts with its id.
3. **No fabricated approval.** An `accepted` or `rejected` decision MUST name, in `authority`, a SIGH record that has not been revoked and whose kind can decide: `decision`, `acceptance`, `rejection`, `review`, `override` or `delegation`. A `proposed` decision MAY cite an objective, constraint or delegation as context, but not an acceptance.
4. **Lineage is explicit.** A `superseded` record names `superseded_by`. A `promoted` proposal names `promoted_to`, which is a decision.
5. **No silent promotion of inference.** A record whose `origin` is `inferred`, `derived` or `unknown` MUST NOT be `verified` or `partially-verified` unless it cites `evidence`. Evidence of `unknown` origin MUST NOT be `verified`.
6. **Classification inheritance.** A record MUST be at least as restricted as every record in its `derived_from`, unless `declassified_by` names a SIGH record.
7. **Recipients imply restriction.** A record with `recipients` MUST NOT use a publishable classification.
8. **Links resolve.** Relative Markdown links in records, and with `--links` in the whole project, point at existing files and headings.
