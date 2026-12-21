# Information governance

CRAP records often refer to material that must not be published: private prompts, confidential data, personal information, restricted research. Governance makes the handling of that material explicit and, where practical, enforced by tools rather than by judgement.

## Classifications

Each record has one `classification`. The list is configured per project in `crap/config.json`, ordered from least to most restrictive. The default is:

| Classification | Typical use |
|---|---|
| `public` | Safe to publish |
| `project` | For the project's contributors |
| `research` | Research material with its own handling terms |
| `restricted` | For named recipients only |
| `confidential` | Commercially or legally sensitive |
| `personal` | Personal information about an individual |

```json
{
  "classifications": ["public", "project", "research", "restricted", "confidential", "personal"],
  "publishable": ["public"]
}
```

`publishable` lists the classifications that disclosure exports may publish.

## Permitted recipients

`recipients` names who may receive a restricted record: people, roles or groups, for example `maintainers` or `security-team`. Recipients are free text interpreted by the project's own tooling and permissions; CRAP does not define identities. A record with recipients cannot be publishable.

A harness MAY map recipients to its own routing classes, so that records are only given to the agents or routes allowed to see them. The mapping belongs to the harness configuration, not to the record.

## Inheritance

Content inherits the most restrictive classification of what it was derived from (`derived_from`). A summary of a confidential report is confidential unless a human decides otherwise, recorded as a SIGH record named in `declassified_by`. The SIGH record MUST NOT be revoked, MUST be of a kind that can decide (not an `objective` or a `constraint`), and MUST NOT be the declassified record itself. A superseded SIGH record draws a warning: cite the authority in force.

A reference is not derivation. A public decision may cite restricted evidence by id. Exports then show the reference without its content.

## Redaction

Text between `<!-- crap:redact -->` and `<!-- /crap:redact -->` is removed from exports at publishable classifications. Redaction is for incidental detail in an otherwise publishable record. Material that is mostly sensitive belongs in a restricted record that is referenced instead.

## Publication eligibility

A record is eligible for publication when its classification is listed in `publishable` and it has no recipients. Exports filter by eligibility deterministically. No model is asked to decide.

## Provenance of information

`derived_from`, `evidence` and `refs` let a reader trace where each piece of information came from, and let tools check inheritance.

## What CRAP does not do

CRAP is not a legal certification system. It does not interpret law, licences or provider contracts, and does not add recurring gates where an agent judges legal or contractual questions. Existing legal obligations, provider restrictions and safety controls apply unchanged.

When a genuine restriction prevents some work, record the blocker once, as a SNITCH or PISS record, or in the affected decision. Do not escalate the same unchanged blocker again, and continue with independent authorised work.

## Enforcement

`crap check` enforces classification membership, inheritance, the authority behind each declassification, and the recipients rule. Export filtering and redaction are part of the planned tooling ([roadmap](../../ROADMAP.md)). Workspace permissions, such as which folders a tool or agent can read, are the stronger boundary where a harness supports them. CRAP classifications describe intent; permissions enforce it.
