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
  "format": 1,
  "classifications": ["public", "project", "research", "restricted", "confidential", "personal"],
  "publishable": ["public"]
}
```

`publishable` lists the classifications that disclosure exports may publish. The other keys are described under [configuration](records.md#configuration).

## Permitted recipients

`recipients` names who may receive a restricted record: people, roles or groups, for example `maintainers` or `security-team`. Recipients are free text interpreted by the project's own tooling and permissions; CRAP does not define identities. A record with recipients cannot be publishable.

A harness MAY map recipients to its own routing classes, so that records are only given to the agents or routes allowed to see them. The mapping belongs to the harness configuration, not to the record.

## Inheritance

Content inherits the most restrictive classification of what it was derived from (`derived_from`). A summary of a confidential report is confidential unless a human decides otherwise, recorded as a SIGH record named in `declassified_by`. The SIGH record MUST NOT be revoked, MUST be of a kind that can decide (not an `objective` or a `constraint`), and MUST NOT be the declassified record itself. A superseded SIGH record draws a warning: cite the authority in force.

A reference is not derivation. A public decision may cite restricted evidence by id. Exports then show the reference without its content.

## Redaction

Text between `<!-- crap:redact -->` and `<!-- /crap:redact -->` is removed from exports at publishable classifications. Redaction is for incidental detail in an otherwise publishable record. Material that is mostly sensitive belongs in a restricted record that is referenced instead.

Redaction applies only to exports. The record itself still holds the marked text, so a redaction block protects nothing in a store that is published as it stands ([public stores](#public-stores)).

## Publication eligibility

A record is eligible for publication when its classification is listed in `publishable` and it has no recipients. Exports filter by eligibility deterministically. No model is asked to decide.

## Public stores

A store is public when its `config.json` has `"public": true`. A public store is published as it stands, for example in a public repository, so every record in it is published, with no export in between. A store whose files anyone can read, such as one in a public repository, SHOULD be declared public.

In a public store:

- every record's classification MUST be in `publishable`;
- a record MUST NOT have `recipients` (as everywhere, a record with recipients cannot be publishable);
- a record's body MUST NOT hold a redaction marker outside code, and neither may any other Markdown file in the store, such as `crap/README.md`. A marker is the HTML comment `<!-- crap:redact -->` or `<!-- /crap:redact -->`. Only two things count as code: a fenced code block that is closed, whose opening line has at most three spaces before the fence, and an inline code span that opens and closes on one line, outside an HTML block. A fence that is never closed is not code. Any other occurrence of the text `crap:redact`, in any case, whether in a comment or in plain text, is treated as a marker, because a tool that misses a marker publishes the text it marks;
- a writer creates new records at a publishable classification, and MUST NOT create one at any other.

A record that may not be published belongs in a store that is not public, kept outside the published repository. In any store, a record whose classification is not publishable is named by its identifier alone, without a slug, so that its title does not reach file names, version-control logs or listings ([identifiers](records.md#identifiers)).

A check of the current files is not enough on its own. Version control keeps every earlier commit readable, so a record that was removed or reclassified, or a store that was made public later, can still publish what an earlier commit held. A guard on publication, such as a hook that runs before a push, MUST check each outgoing commit, not only the last. CRAP's own store is public.

## Provenance of information

`derived_from`, `evidence` and `refs` let a reader trace where each piece of information came from, and let tools check inheritance.

## Changes to accepted decisions

A SIGH acceptance, rejection or review binds the Decision section of the decision it decided by a digest of its text ([binding](sigh.md#binding-approval-to-a-decision)). Every other section stays editable. An editorial change outside the Decision section, such as a corrected link or a clearer Problem, needs no new SIGH record. A change inside the Decision section, however small, needs a human to decide the new text in a new SIGH record that supersedes the first and carries the new digest, and an entry in the decision's Revisions section. A record that a human approved is never rewritten to look as if the human approved something else.

## What CRAP does not do

CRAP is not a legal certification system. It does not interpret law, licences or provider contracts, and does not add recurring gates where an agent judges legal or contractual questions. Existing legal obligations, provider restrictions and safety controls apply unchanged.

When a genuine restriction prevents some work, record the blocker once, as a SNITCH or PISS record, or in the affected decision. Do not escalate the same unchanged blocker again, and continue with independent authorised work.

## Enforcement

`crap check` enforces classification membership, inheritance, the authority behind each declassification, the recipients rule and, in a public store, the publication rules on the current files. Checking each outgoing commit belongs to the hook or service that publishes them. Export filtering and redaction are part of the planned tooling ([roadmap](../../ROADMAP.md)). Workspace permissions, such as which folders a tool or agent can read, are the stronger boundary where a harness supports them. CRAP classifications describe intent; permissions enforce it.
