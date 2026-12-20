# Integrating CRAP with agent harnesses

CRAP is harness-independent: records are files, and the tool is a command. An integration teaches a harness's agents when to create, read and check records, without growing every prompt or calling a model where a command will do.

## Principles

- **A sentence, not a manual.** The always-loaded instruction is one or two sentences pointing at an on-demand skill or document. The full method loads only when an agent is about to record or read provenance.
- **Commands for structure.** Agents use `crap new`, `crap check`, `crap list` and `crap inspect`. Validation, filtering and reference checks never need a model.
- **Read by id.** Agents start from `crap list` or an index, then `crap inspect` single records. Nobody ingests the whole history.
- **Record at the significance threshold.** Only significant decisions, genuine challenges and real human authority are recorded ([proportionality](../methodology.md#proportionality)).
- **Reuse what the harness already keeps.** If the harness already records owner requirements, gate results or reviews, records reference them rather than copying them.
- **The user chooses, per project.** Agents record only in projects the user has not opted out of. The choice is kept in the user's own settings, not in the repository, so collaborators are unaffected. Proposed in [PISS-0005](../../crap/piss/PISS-0005-let-users-opt-projects-in-or-out-of-crap.md).
- **Never widen access.** CRAP classifications and recipients map onto the harness's existing routing and isolation. An integration never lets an agent see what its route could not see before.

## By role

| Role | Integration |
|---|---|
| Coordinator | Decides when a record is warranted. Writes SIGH records from the owner's own words, and never writes one without them. Drafts CRAP decisions as `proposed`. Accepts them only under a recorded authority. Keeps records current at handover. |
| Architect | Writes alternatives as PISS proposals and draft decisions. Records challenges to assumptions as SNITCH. |
| Independent reviewer | Records disagreements as SNITCH and review outcomes as evidence. Records a human review as SIGH only when a human gave it. |
| Implementation worker | Produces evidence of what was built and checked (EV), normally through `crap collect` from its checks. Creates no decisions. |
| Research specialist | Records findings with origin and verification. Speculative findings go in PISS. |
| Mechanical worker | Records nothing beyond its normal checks. |
| Verification worker | Supplies the evidence that moves a claim from `unverified` to `verified`, or the SNITCH record when it refutes one. |

## By concern

| Concern | Integration |
|---|---|
| Session handovers | A handover lists the open PISS and SNITCH records and the decisions changed in the session, by id. It does not restate them. |
| Persistent memory | Agent memory is private working context, not provenance. It MAY point at records by id; records never depend on it. |
| Tool validation | `crap check` joins the harness's existing checks (gates, CI). CRAP adds a command, not an agent tool, so a harness check on agent tools needs no change unless the harness exposes CRAP as a tool. |
| Context management | `list` and `inspect` keep reads small. Records are short by design, with deep material referenced as evidence. |
| Information isolation | Recipients and classifications map onto the harness's routing classes. Export filtering is deterministic. Restricted material stays where the harness already keeps it, referenced by id. |

## Reference integration

[Pi](pi.md) is the first reference integration.
