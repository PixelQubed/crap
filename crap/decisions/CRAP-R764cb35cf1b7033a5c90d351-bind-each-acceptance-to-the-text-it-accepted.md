---
id: CRAP-R764cb35cf1b7033a5c90d351
type: decision
title: Bind each acceptance to the text it accepted
status: proposed
date: 2026-12-21
classification: public
proposed_by: [agent]
authority: none
refs: []
evidence: []
---

# CRAP-R764cb35cf1b7033a5c90d351: Bind each acceptance to the text it accepted

## Problem

An approval was a pointer from a decision to a SIGH record, and nothing more. The SIGH record named nothing, so:

- anyone could change an accepted decision's Decision section, and `check` stayed clean;
- two branches, one accepting a decision and one rewriting its Decision section, merged without a conflict into an accepted decision whose text nobody had accepted. Naming the decision's ID on the SIGH record would not have caught it: a retention period changed from 7 days to 365 days keeps the same ID;
- one SIGH record could be cited as the authority of any number of decisions it never mentioned.

Authority also had no sense of time. Revoking a SIGH record failed every decision it had ever authorised, including those made correctly while it was in force, and the documented repair was to overwrite `authority:`, which erased the original attribution. Superseding a SIGH record had no effect at all, so a decision made under a replaced delegation passed.

## Human contribution

On 20 December 2026 the maintainer asked for a plan to fix the findings of a review of the tool. On 21 December 2026, asked "Start the next fix slices?", the maintainer said:

> Start the slices now

The coordinating agent then put four questions to the maintainer, who answered on 21 December 2026:

- Asked how approval should be bound to a decision, given that nothing tied a SIGH record to the decision's wording: "Name it plus a digest (Recommended)".
- Asked which sections of an accepted decision should be frozen, so that changing them needs a new acceptance: "Decision only (Recommended)".
- Asked what happens to decisions a SIGH record authorised earlier when it is later superseded or revoked: "Effective from its date (Recommended)".
- Asked whether a SIGH record of kind `review` can accept a decision on its own: "Yes, a review can accept".

The first three answers were the options the agents had recommended. The fourth was not: the agents had recommended that a review could not accept.

## Agent contribution

A coordinating AI agent planned the change from an internal review of the tool and wrote the brief. An implementing AI coding agent wrote the digest, the rules, `crap accept`, the tests, the specification changes, the migration of this store's SIGH records and this record, and chose the details below within the brief. The reasoning here is the agents', not the maintainer's.

After the maintainer's fourth answer, the coordinating agent read the first answer as applying to reviews too: a review that is the authority of an accepted or rejected decision carries the digest of that decision's Decision section, as an acceptance does, and a review of a proposed decision, or of none, may name decisions without one. That reading has not yet been put to the maintainer.

The implementing agent chose, within the brief:

- `revoked_by:`, naming the SIGH record in which a human withdrew another, to date a revocation, and `revocation: void` on the revoked record for authority that was never valid. A revoked record without `revoked_by:` counts as void, which is how every revocation was treated before.
- When the authority was given: the SIGH record's own date, except for a delegation, where an agent decides under it later, so the decision's date counts if it is later. Dates are days, so a change on the same day as the authority fails, because the order cannot be shown.
- That a delegation need not name the decisions made under it. It covers decisions made after it, within its scope, and requiring it to name each one would mean editing the human's record for every delegated decision. This differs from the brief, which asked every deciding kind to name its decisions back; it is for the coordinating agent and the maintainer to confirm.
- That any active SIGH record that names a decision in `decides:` decides it again once its original authority has ended, so a decision whose authority was void can be decided again without overwriting `authority:`.
- That `crap accept` runs under Node.js's permission model with read access only, so that it cannot write a file rather than merely not doing so.
- That the change belongs to specification 0.2 and format 1: 0.2 is an unreleased draft, and a format-1 reader that predates these fields rejects them as unknown rather than misreading them.

## Alternatives

- Name the decision without a digest. Rejected by the maintainer's first answer; the 7-to-365-day case shows why.
- Store the digest on the decision instead of the SIGH record. Rejected by the agents: whoever edits the text could update the digest in the same file.
- Freeze Consequences or every section. Rejected by the maintainer's second answer: other sections stay editable without a new acceptance.
- Keep revocation void from the start, and superseding without effect. Rejected by the maintainer's third answer.
- Forbid a review from accepting. The agents' recommendation, rejected by the maintainer's fourth answer.
- Signatures or accounts. Rejected by the agents as disproportionate; whether a SIGH record is true stays a matter for human review.
- Detect an overwritten `authority:` or a changed record in Git history. Left for later work: this change only documents that a re-decision never overwrites `authority:`.

## Challenges

None recorded.

## Evidence

No EV record. Observed by the implementing agent and not yet checked by a human: a fixed digest test for the specification's worked example, with line-ending, white-space, fence and heading variants; tests for a matching digest, an edit inside and outside the Decision section, a missing `decides:`, each wrong form, an entry naming a proposal, and each new rule as a warning at format 0; two real Git merges, one accepting text V1 while the other rewrites it to V2, and one accepting a 7-day retention while the other changes it to 365 days, each now failing on the merged tree; supersession and revocation after and on the day of the authority, void revocation, missing dates, delegations, re-acceptance and re-decision; reviews that accept with and without a digest; and `crap accept`, whose output matches the check's digest and which leaves the store unchanged. This store and the example project pass `check --links --all --strict`.

## Decision

A SIGH record names the decisions it decides in `decides:`. An `acceptance` or `rejection`, and a `review` that is the authority of an accepted or rejected decision, binds each with the SHA-256 digest of the decision's normalised Decision section; a `decision`, `override` or `delegation` names it by ID. The authority of an accepted or rejected decision names it back, unless it is a delegation, and an active SIGH record's digest must match the Decision section. Superseded and revoked authority takes effect from the date of the record that superseded or revoked it, named in `superseded_by:` or `revoked_by:`; decisions given before it stand with a warning, and `revocation: void` withdraws authority that was never valid. A decision is decided again in a new SIGH record, and `authority:` is never overwritten. `crap accept <decision>` prints the `decides:` line for the human's own record and never writes a file. These are errors in a store of format 1 and warnings in a store of format 0. The [SIGH specification](../../docs/spec/sigh.md#binding-approval-to-a-decision) states the rules, and [the CLI design](../../docs/cli.md#accepting-a-decision) the command.

## Consequences

Every accepted or rejected decision in a format-1 store needs a SIGH record that names it, and a change to its Decision section, however small, needs a new decision by a human, recorded in Revisions. Editorial changes elsewhere need nothing. Seven of this store's SIGH records gained a `decides:` line, a mechanical edit of records whose statements name the decisions they cover, for the maintainer to review as their own records. The delegation SIGH-0005 was left unchanged: its statement does not name the decisions made under it. Stores created by `crap init` since format 1 was introduced now fail `check` until their SIGH records name their decisions; `crap accept` prints each line. Dates are days and record when a record was created, so the time rules can only order what the dates order; Git history is not consulted.

## Revisions

None recorded.
