# SNITCH challenges

**SNITCH Notes Instances That Challenged Hypotheses.** A challenge record captures a genuine disagreement or correction: a human rejecting an agent's recommendation, an agent challenging a human's assumption, independent reviewers disagreeing, an experiment contradicting an expectation, a failed hypothesis, a rejected implementation, or evidence that changed direction.

SNITCH exists to preserve what was learned when someone was wrong, including the record's author. It MUST NOT be used to manufacture conflict or to perform criticism. A project with no recorded challenges is not deficient.

## Fields

| Field | Required | Meaning |
|---|---|---|
| `type` | yes | `challenge` |
| `challenger` | yes | `human`, `agent`, `reviewer` or `evidence` |
| `challenged` | yes | `human`, `agent`, `reviewer` or `evidence` |

## Sections

| Section | Content |
|---|---|
| Original position | What was believed or recommended, and by whom |
| Challenge | What was challenged, by whom, and on what grounds |
| Evidence | The evidence on each side, with its verification state |
| Resolution | How it was resolved and who decided, or "Open." |
| What was learned | What changed: knowledge, process or direction |

## Lifecycle

`open` until resolved, then `resolved`. A resolution that changes a decision links the decision, and the decision links the challenge in its "Challenges" section.
