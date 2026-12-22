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

## History

The rules above judge the records as they are. They cannot see what was removed, reversed or rewritten, because each of those leaves records that are valid on their own. `crap check --since <rev>` reads the store at an earlier Git revision, with the same parser, and compares it with the current records. A record that the grammar cannot read is read as earlier versions read it, and one that no version reads is reported, never left out silently. It is opt-in, and a project runs it on a pull request, against the branch the pull request will merge into ([checking history](../cli.md#checking-history)). It decides nothing about who is right. It reports differences that a reviewer should see.

- **Removed.** A record at the revision is gone: a warning, `history.removed`. Records are not deleted to change history, but a removal can be deliberate, so it is for a reviewer to judge, and the warning does not fail a check. A rename that keeps the ID is not a removal, and neither is a record that moved to another store of the project. A store at the revision that is gone, deleted, moved or without its `config.json`, is one warning that names it and its record count; a store with no counterpart at the revision gets a `history.store` warning, and nothing in it is compared. A record removed in one change and created again in a later one is not seen by the later comparison.
- **Status.** A status moved to one that [its type does not allow](records.md#status-transitions): an error, `history.status`.
- **Decided text.** A decision that was `accepted`, `rejected` or `superseded` at the revision has a Decision section with another digest, whatever its status is now. A decision that is superseded keeps the text that was decided: rewriting it while superseding it is the same change. This is an error, `history.decided`, unless a SIGH record that was not in the store at the revision, and is `active`, decides the new text: a `decision` or `override` that names the decision, or an `acceptance` of an accepted decision, a `rejection` of a rejected one or a `review`, with the new digest. A decision whose authority is a delegation or an override is judged the same way. It catches a decision's text and its SIGH record being rewritten together, which `binding.digest` cannot, because the two agree. A decision that is accepted or rejected now is listed as decided again.
- **A human's record.** A SIGH record that existed at the revision is not edited afterwards: another `kind`, a changed Statement, or a changed `decides` list is an error, `history.digest`. A new decision is a new SIGH record that supersedes the old one. Its `status` changes as it ends, and the Scope of a SIGH record other than a delegation may be clarified. **One exception:** a record that had no `decides` may gain one when each entry names a decision that was `accepted`, `rejected` or `superseded` at the revision, and whose `authority` named this record then, and any digest is that of the decision's Decision section at the revision. That is the migration to [approval binding](sigh.md#binding-approval-to-a-decision); it records what the decision's `authority` already said, and approves nothing new. A decision that was only proposed, with the record as context, cannot be accepted through it.
- **Frozen fields.** The fields that carry authority do not change once set, an error, `history.frozen`: of a SIGH record that existed at the revision, `by`, `date`, `revocation`, and the values of `revoked_by` and `superseded_by`; the Scope of a `delegation`, because it is the boundary of what agents may decide; and the `date` of a decision, because the order of dates judges its authority. A value going from absent to set, such as a record gaining `superseded_by` as it is superseded, is a step in its life, not a change.
- **Authority.** The `authority` of a decision that was `accepted`, `rejected` or `superseded` at the revision names another record, or none: an error, `history.authority`. A decision's `authority` is never overwritten; a re-decision is a new SIGH record named in the Revisions section ([SIGH](sigh.md#rules)). A `proposed` decision gaining the authority that accepts it is not a change.
- **Reused ID.** An ID that existed at the revision names a record of another type, or a record with another `date` whose title shares no word with the old one: an error, `history.reused`. A word is a run of three or more letters or digits, compared in lower case, apart from `the`, `and`, `for`, `with`, `from`, `that`, `this`, `are` and `not`. A change of title alone is an edit. A change of date alone is not a reuse, but the date of a decision or a SIGH record is frozen. A title with no such word cannot show a difference. An ID reused on the same day for a record of the same type with a retitle is not detected; the removal of the old record is what a reviewer sees. A reused ID is not compared further.
- **Publication.** `publishable` gained a classification, or `public` went from `true` to `false`: a warning, `history.publishable`. Widening what may be published needs a human's decision, and this tool does not know who made it. Raising a record's classification does not unpublish what a revision already published, and lowering one is not reported here.
- **For the reviewer.** Each decision that is `accepted` or `rejected` now and was not at the revision, and each decision decided again, is listed with its Decision digest as `history.accepted`, a note that is not a problem.

The history rules read Git. They cannot tell whether a SIGH record that was added is true: a reviewer reads its Statement. A project that rewrites its history changes what a revision holds. An unreachable or unfetched revision, a project that is not in a Git repository, a shallow clone that lacks the revision and a store that is a repository of its own, such as a submodule, stop the check with `history.unavailable`; it does not guess.

## What CRAP does not do

CRAP is not a legal certification system. It does not interpret law, licences or provider contracts, and does not add recurring gates where an agent judges legal or contractual questions. Existing legal obligations, provider restrictions and safety controls apply unchanged.

When a genuine restriction prevents some work, record the blocker once, as a SNITCH or PISS record, or in the affected decision. Do not escalate the same unchanged blocker again, and continue with independent authorised work.

## Enforcement

`crap check` enforces classification membership, inheritance, the authority behind each declassification, the recipients rule and, in a public store, the publication rules on the current files; with `--since` it also compares them with an earlier revision ([history](#history)). Checking each outgoing commit for what it published belongs to the hook or service that publishes them. Export filtering and redaction are part of the planned tooling ([roadmap](../../ROADMAP.md)). Workspace permissions, such as which folders a tool or agent can read, are the stronger boundary where a harness supports them. CRAP classifications describe intent; permissions enforce it.
