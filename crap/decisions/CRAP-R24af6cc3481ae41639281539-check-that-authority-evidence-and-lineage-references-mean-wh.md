---
id: CRAP-R24af6cc3481ae41639281539
type: decision
title: Check that authority, evidence and lineage references mean what they claim
status: proposed
date: 2026-12-21
classification: public
proposed_by: [agent]
authority: none
refs: []
evidence: []
---

# CRAP-R24af6cc3481ae41639281539: Check that authority, evidence and lineage references mean what they claim

## Problem

`crap check` checked that authority, declassification, evidence and lineage references resolved, but not that they meant what they claimed. Each of these passed:

- A record declassified by a SIGH record that had been revoked, by an `objective` or `constraint`, or by itself. Only the decision path checked the authority's status and kind.
- An `accepted` decision whose authority was a `rejection`, a `rejected` decision whose authority was an `acceptance`, and an `authority:` field on a proposal, challenge, authority or evidence record, which nothing read.
- An inferred, derived or unknown-origin claim marked `verified` whose evidence was itself, another inference citing it back, or only withdrawn or refuted records. Any non-empty `evidence:` list was enough.
- A record superseding itself, two records superseding each other, a successor of another type, a successor that did not name its predecessor, and a proposed draft named as the successor of an accepted decision, which retired the decision without any human authority.

Two branches that each passed `check` could merge cleanly into a tree with any of these problems.

## Human contribution

On 20 December 2026 the maintainer asked for a plan to fix the findings of a review of the tool, and later to start this part of it.

- Asked "A record's `declassified_by` names a SIGH approval that has since been superseded (not revoked). Should `crap check` treat that as an error or a warning? A revoked approval is an error either way.", the maintainer chose "Warning", the option the agents had recommended.
- Asked whether three rules that involve judgement, among them "`verified` claims with no evidence cited", should start as warnings or as errors, the maintainer chose "Warnings first", the option the agents had recommended.
- Asked "Should each field be allowed only on the record types it belongs to?", the maintainer chose "Yes, per type", the option the agents had recommended. That choice is why `authority:` is now allowed only on decisions. The rest of the per-type field rules are later work.

## Agent contribution

A coordinating AI agent planned the change from an internal review of the tool and wrote the brief. An implementing AI coding agent wrote the rules, the search helper, the tests, the specification changes and this record, and chose the details below within the brief. The reasoning here is the agents', not the maintainer's.

## Alternatives

- Make a superseded declassifier an error. The maintainer chose a warning.
- Start the rule for a proposal marked `verified` without evidence as an error. The maintainer chose to start judgement rules as warnings.
- Forbid `authority:` on other types through the schema. Kept as a check with its own code by the agents, so that the problem is named; per-type field rules for every field are later work.
- Count `refs:` as support. Rejected by the agents: evidence cited to record a disagreement would then ground the claim it disagrees with.
- Let grounding pass through withdrawn or refuted intermediate evidence. Rejected by the agents: a chain is only as live as its links.
- Require a decision's successor to be `accepted` at once. Rejected by the agents: a decision revised twice has a `superseded` successor. Such a successor is allowed, and is checked in turn against its own successor.
- Make one-sided lineage a warning. Not needed: no record in this store or the example project relies on it, so it is an error.
- Limit a declassification to the sources it names, and bind approvals to the text they approve. Left for later work.

## Challenges

None recorded.

## Evidence

No EV record. Observed by the implementing agent and not yet checked by a human: the tests cover every SIGH kind against both outcomes; `authority:` on each type that is not a decision; revoked, objective, constraint, self and superseded declassifiers; self-citation, loops of two and three records, withdrawn, superseded, refuted and disputed evidence, support through `refs:` only, an ambiguous evidence ID, a grounded chain and a chain of 5,000 records; self-supersession, loops, cross-type and one-sided lineage, and a proposed successor; and four two-branch Git merges whose branches each pass `check`: the merged tree now fails in all four, where before only the authority case failed. This store and the example project gained no problems.

## Decision

`crap check` applies the decision authority test to `declassified_by`: the SIGH record is not the record itself, is not revoked and is of a deciding kind, and a superseded one is a warning. An accepted decision cannot rest on a `rejection`, nor a rejected one on an `acceptance`, and only decisions have `authority:`. A verified inference must reach, through `evidence:` alone and without returning to itself, a current, unrefuted, undisputed evidence record of observed, documented or human-specified origin; no record cites itself; a proposal of observed, documented or human-specified origin marked `verified` without evidence is a warning. Supersession names a successor of the same type, never itself, and both sides agree; `superseded_by` forms no loop; and a decision's successor is accepted or itself superseded. Each rule has its own problem code, listed in [the CLI design](../../docs/cli.md#problems-and-exit-codes), and the [records specification](../../docs/spec/records.md#rules-across-records) states them.

## Consequences

Stores that relied on any of these patterns now fail `check`, and must fix the records rather than the tool. `authority:` must be removed from records that are not decisions. A successor must name its predecessor in `supersedes:`. A merged tree must be checked as a whole, since each branch can pass on its own. Superseding or withdrawing a cited evidence record makes every verified inference that relies on it alone fail grounding until the claim cites the successor or other live evidence. This is deliberate: a claim is only as current as its evidence. Superseded authority for decisions, the scope of a declassification and whether a `review` can accept are not yet checked.

## Revisions

None recorded.
