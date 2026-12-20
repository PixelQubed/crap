# Reference integration: Pi

Status: design (P0). Implementation is planned for P1 ([roadmap](../../ROADMAP.md)).

[Pi](https://github.com/badlogic/pi-mono) is a terminal coding-agent harness. The reference setup runs a coordinator session that delegates to role-specific subagents through the `pi-subagents` package: investigators, architects, engineers, interface engineers, verifiers and specialist roles. Each role has its own model routes, and the harness enforces which routes a role may use. Machine-specific configuration for the reference setup is kept outside this repository.

## What the setup already does

The reference setup already practises much of CRAP without the name. The integration adopts these practices rather than duplicating them.

| Existing practice | CRAP mapping |
|---|---|
| The owner's requirements are recorded verbatim with their date, in the workspace that governs the product | SIGH records quote or reference these entries |
| Dated owner decisions override older agent decisions, handovers and contracts | SIGH `decision` and `override` records. Superseded agent decisions are marked `superseded`. |
| Workers' checks run as gates, recorded by the harness | Evidence (EV) records proposed by `crap collect` from gate results |
| A verifier from a different model family reviews each writer's work | Review outcomes as evidence. Disagreements as SNITCH. |
| Routing boundaries keep certain work and material away from certain model routes | Recipients and classifications map onto those routing classes. CRAP never widens them. |
| A tool-mention check confirms that prompts only name tools each role has | Unchanged. CRAP adds a command, not an agent tool. |
| Handovers lead with the owner's latest words, then state, decisions and the next action | Handovers list changed and open records by id |

## Design

1. **Instruction.** One sentence in the coordinator's standing instructions: record significant decisions with CRAP, using an on-demand skill. Workers' shared rules gain one sentence about creating evidence and never writing SIGH records without the owner's words.
2. **Skill.** A `crap` skill, loaded only when needed, holds the record types, proportionality table and commands.
3. **Commands.** Agents run the CLI through the harness's shell tool. No new agent tool or model call is needed.
4. **Roles.** The coordinator owns SIGH and decision acceptance. Architects draft decisions and PISS proposals. Verifiers record SNITCH and review evidence. Engineers record evidence through `crap collect`. Mechanical work records nothing.
5. **Routing.** Restricted records are only named, never quoted, in briefs for routes that may not see them. Records follow the route rules the harness already enforces. An analysis record that a route may not read is never given to that route as CRAP content either.
6. **Cost.** No start-up cost beyond one sentence. No extra agent calls: records are written by the agent that made the decision, at the moment it is made.

## Open questions

- How many records per week make the cost proportionate in practice. This is unmeasured; see the project's PISS records.
- Whether `crap collect` should read the harness's gate records directly, or a neutral export of them.
