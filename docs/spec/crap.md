# CRAP decisions

**CRAP Records Architectural Provenance.** A decision record explains one significant choice: the problem, who contributed what, the options, the disagreements, the evidence, the decision and its consequences. It extends the familiar architecture decision record (ADR) with contribution attribution, an explicit human authority, and verification-aware evidence.

## Fields

| Field | Required | Meaning |
|---|---|---|
| `type` | yes | `decision` |
| `proposed_by` | yes | Who proposed the approach: any of `human`, `agent`, `reviewer`, `external` |
| `authority` | yes | The SIGH record that accepted or rejected it, or `none` while it is proposed. Once set, it is never overwritten: a decision decided again names the new SIGH record in its Revisions section, and the new record names the decision in `decides` ([SIGH](sigh.md#binding-approval-to-a-decision)). |

## Sections

| Section | Content |
|---|---|
| Problem | What needed deciding and why it mattered |
| Human contribution | What the humans contributed, described rather than measured. Quote them where it matters. |
| Agent contribution | What agents contributed, by role |
| Alternatives | Options considered and why they were not chosen. Link PISS records instead of repeating them. |
| Challenges | Disagreements and corrections, linked as SNITCH records, or "None recorded." |
| Evidence | Supporting EV records with their verification state |
| Decision | What was decided. While `proposed`, this is a recommendation. Once accepted or rejected, the SIGH record binds this section's text; a change to it needs a new decision by a human. |
| Consequences | What follows, including costs and risks |
| Revisions | Dated later changes, each linked to the record that caused it, including each SIGH record that decided the decision again |

## Accepted under delegation

When an owner delegates a scope to agents (a SIGH `delegation`), an agent MAY accept a decision inside that scope by citing the delegation as its authority. The record MUST say in "Human contribution" that the owner has not reviewed it individually, and the owner MAY later accept, revise or reject it with a SIGH `review`, `acceptance` or `rejection`, which names the decision in `decides` with the digest of its Decision section.

## Contribution attribution

Contributions are recorded as roles and acts, never as percentages of generated code. Useful human contributions include: setting the objective, choosing between alternatives, rejecting a recommendation, supplying domain knowledge, designing an experiment, finding a defect, and verifying a result. Agent contributions are described by role (coordinator, architect, implementer, researcher, reviewer), and SHOULD name the agent where it is known, for example "ChatGPT" or "Claude". Commit metadata (authors, trailers) MAY be referenced as evidence. CRAP does not require attribution in commit messages. Projects decide their own commit conventions.

## Rationale attribution

A record MUST make clear whose reasoning it states:

- A human's own rationale is quoted, or attributed to them by name or role.
- Reasoning written by the record's author, human or agent, is that author's, and MUST NOT be presented as the human's.
- Where a human adopts a document written with an agent's help, its reasons are the document's. The human accepted them by issuing it, and how authorship was divided is recorded as unknown unless it is known.
- An agent's recommendation stays separate from the human's decision: the decision is `proposed` until a SIGH record accepts it.
