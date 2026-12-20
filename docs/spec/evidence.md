# Evidence

An evidence record (`EV`) points at something observable that supports or refutes a claim: a test run, a benchmark, an experiment, a document, a commit, a research note or a verification report. It records where the evidence is and how to reproduce it. It does not copy restricted material.

## Fields

| Field | Required | Meaning |
|---|---|---|
| `type` | yes | `evidence` |
| `origin` | yes | Where the claim comes from (below) |
| `verification` | yes | How well it has been checked (below) |
| `commits` | no | Commit hashes the evidence applies to |

## Sections

Claim, Source, Reproduction.

## Origins

The origin of a claim says where it came from. It says nothing about whether it is true.

| Origin | Meaning |
|---|---|
| `observed` | Seen directly: a test run, a measurement, a reproduced behaviour |
| `documented` | Stated by a source: specification, documentation, paper or vendor material |
| `derived` | Calculated or deduced from other evidence, which it cites |
| `inferred` | A reasoned conclusion that has not been observed directly |
| `human-specified` | Stated by a human as a requirement or fact of the project |
| `unknown` | Not known |

## Verification states

| State | Meaning |
|---|---|
| `unverified` | Not yet checked |
| `partially-verified` | Some of it checked, or checked under limited conditions |
| `verified` | Checked, and the check is cited |
| `disputed` | Contradicted by other evidence, not yet resolved (usually with a SNITCH record) |
| `refuted` | Shown to be false |
| `superseded` | Replaced by later evidence |

Origin and verification are independent. A documented claim may be refuted. An inferred claim may later be verified, but only by citing evidence, and that rule is enforced by `crap check`.

## Tying evidence to its conditions

Measurements and test results SHOULD name the revision, inputs and environment they apply to. A result without its conditions is weaker evidence, and its verification state should say so.
