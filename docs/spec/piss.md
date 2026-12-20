# PISS proposals

**PISS Is Still Speculative.** A proposal record holds something that is not yet established: a hypothesis, a proposed architectural change, an experimental alternative, a research question, an assumption that needs validating, an unconfirmed performance expectation, or an exploratory implementation idea.

PISS records are visibly distinct from decisions and findings: different identifiers, folder, type and lifecycle. Tools and disclosure documents MUST NOT present an open proposal as an established fact.

## Fields

| Field | Required | Meaning |
|---|---|---|
| `type` | yes | `proposal` |
| `origin` | yes | Where the idea or claim came from ([evidence](evidence.md#origins)) |
| `verification` | yes | How far it has been checked ([evidence](evidence.md#verification-states)) |
| `promoted_to` | when `promoted` | The decision the proposal became |

## Sections

Proposal, Rationale, Assumptions, Validation, Outcome.

## Lifecycle

| Status | Meaning |
|---|---|
| `open` | Under consideration |
| `accepted` | Adopted without needing a separate decision record |
| `promoted` | Became a CRAP decision, named in `promoted_to` |
| `rejected` | Not adopted. Keep the record when its reasoning has future value. |
| `deferred` | Postponed. Say what would reopen it. |
| `superseded` | Replaced by another proposal, named in `superseded_by` |

A proposal's verification can improve while it stays open. Promotion to a decision needs appropriate evidence and review; it does not happen automatically when verification changes.
