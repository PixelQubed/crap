# SIGH authority

**SIGH Is Guided by Humans.** An authority record holds a human's objective, constraint, delegated scope, override, review outcome, acceptance or rejection. It is how CRAP shows who was responsible for a decision, and how it lets agents work autonomously within boundaries that a human actually set.

## Fields

| Field | Required | Meaning |
|---|---|---|
| `type` | yes | `authority` |
| `kind` | yes | `objective`, `constraint`, `decision` (the human decided directly), `delegation`, `override`, `review`, `acceptance` or `rejection` |
| `by` | yes | The human or role who gave it, for example `owner` or `maintainers` |

## Sections

| Section | Content |
|---|---|
| Statement | The human's words, quoted exactly, with when and where they were given |
| Scope | What it authorises, constrains or decides, and what it does not |

## Rules

1. A SIGH record MUST quote or faithfully reference something a human actually said or did. Agents MAY write the record; they MUST NOT invent its content.
2. Approval is specific. A general objective or constraint does not accept every decision made in pursuit of it. Only a `decision`, `acceptance`, `rejection`, `review`, `override`, or a `delegation` whose scope covers the decision, can serve as a decision's authority. An `acceptance` cannot reject a decision, and a `rejection` cannot accept one.
3. A `delegation` defines a boundary within which agents act without asking, and MUST state that boundary. Routine actions inside it need no further confirmation. SIGH exists to remove unnecessary confirmation loops, not to add them.
4. Records are `revoked` when a human withdraws them, and `superseded` when replaced. Decisions that relied on a revoked authority fail `crap check` until they are re-decided, and so do records declassified by one.

Rule 2 is partly checkable: `crap check` ensures that accepted and rejected decisions name an unrevoked SIGH record of a deciding kind, whose kind does not contradict the outcome, and that only decisions name an `authority`. For the SIGH record named in `declassified_by` it also checks that the record is not revoked, is of a deciding kind and is not the declassified record itself, and it warns when that SIGH record has been superseded ([governance](governance.md#inheritance)). Whether a superseded SIGH record still backs a decision is not yet checked. Whether a delegation's scope really covers a decision is for reviewers to judge.
