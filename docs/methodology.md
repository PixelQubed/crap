# Methodology

CRAP is a way of working, supported by records and tools. The records are a consequence of the method, not its purpose. This document describes the method; the [specification](spec/README.md) defines the records.

## Principles

1. **Humans lead.** A human sets objectives, owns architecture and accepts responsibility. Agents may act autonomously, but only within scopes a human has delegated (SIGH). Approval is never inferred, assumed or paraphrased into existence.
2. **Record why, not just what.** Version control already records what changed and who committed it. CRAP records the reasoning: the problem, the options, the disagreements, the evidence and the decision.
3. **Contributions are described, not counted.** A human who chose the architecture, rejected a plausible design or found the decisive bug contributed more than any line count shows. Records say what each party did, and whose reasoning each argument is.
4. **Speculation stays labelled.** Hypotheses, proposals and expectations (PISS) are kept apart from decisions until evidence and review promote them. An inference is never silently restated as fact.
5. **Disagreement is information.** Genuine challenges, in either direction, are recorded (SNITCH) with their evidence and outcome. Artificial or performative criticism is not.
6. **Evidence has an origin and a verification state.** Where a claim came from and how well it has been checked are separate facts, and both are recorded.
7. **Disclosure depth is not access.** Explaining more to a reader never grants access to restricted information. Classification and disclosure are separate controls.
8. **Provenance is proportionate.** Trivial actions are not recorded. Effort spent on a record should match the significance of the decision it records.
9. **Deterministic where possible.** Validation, filtering and reference checks are done by tools, not by asking a model to judge.
10. **Independent of harness, model, provider and editor.** CRAP is plain text in a repository. Any tool or person can read and write it.

## Roles

CRAP describes responsibilities, not products. One person or agent may hold several roles.

| Role | Typical holder | Responsibilities in CRAP |
|---|---|---|
| Owner | Human | Objectives, constraints, delegated scopes, acceptance and rejection (SIGH). Accountable for significant decisions. |
| Coordinator | Human or agent | Plans and divides work, decides when a record is warranted, keeps records current, never records approval it has not been given. |
| Architect | Human or agent | Proposes designs and alternatives (PISS, draft CRAP decisions), and challenges assumptions (SNITCH). |
| Implementer | Human or agent | Builds within a delegated scope, records evidence of what was built and checked (EV). |
| Researcher | Human or agent | Investigates questions, records findings with their origin and verification state. |
| Reviewer | Human or agent, independent of the implementer | Checks work against the objective and evidence. Records disagreements (SNITCH) and review outcomes. |
| Mechanical worker | Usually agent | Routine changes within a narrow scope. Normally produces no records beyond evidence of checks. |

## Workflow

1. **Objective.** The owner states an objective or constraint. Record it as SIGH when it governs significant work, quoting the owner.
2. **Exploration.** Ideas, hypotheses and research questions become PISS records when they are worth keeping, including rejected ones whose reasoning has future value.
3. **Decision.** A significant choice becomes a CRAP decision. It starts as `proposed`. It becomes `accepted` or `rejected` only when it cites the SIGH record of the human authority that decided it, or the delegated scope under which an agent decided it.
4. **Implementation and evidence.** Work proceeds. Test runs, benchmarks, reviews and commits that support a decision are recorded as EV and referenced, not copied.
5. **Challenge.** When a position is challenged with evidence, by a human, an agent, a reviewer or an experiment, a SNITCH record keeps the original position, the challenge, the evidence and the resolution.
6. **Revision.** Later evidence may supersede a decision. The old record is kept with its original context, marked `superseded`, and linked to its successor.
7. **Disclosure.** Disclosure documents at four levels are curated from the records for different readers, filtered by classification.

## Proportionality

| Significance | Examples | What to record |
|---|---|---|
| Trivial | Renames, formatting, routine fixes | Nothing beyond version control |
| Notable | A local design choice, a dependency bump with consequences | A line in the changelog or a short evidence record |
| Significant | A component boundary, a data format, a security or privacy choice, an owner override | A CRAP decision, with its SIGH authority and supporting evidence |
| Foundational | Architecture, licensing, public interfaces, irreversible commitments | A CRAP decision with alternatives, independent review and evidence |

When unsure, prefer a short accurate record over a long one. Unknown facts are recorded as "Unknown.", never filled in.

## Learning

CRAP records what the humans learned as well as what the software became: a SNITCH record's "What was learned" and a decision's revisions are the project's institutional memory. Contributors who were not present can follow how understanding developed, not just where it ended up.

## Working with agents

Agents read records progressively: an index or `crap list` first, then individual records by id with `crap inspect`, never the whole history at once. Agents create records with `crap new` and validate them with `crap check`, so structure is enforced by tools rather than by prompt length. See [integration](integration/README.md).

## Information handling

Records carry a classification from the project's configured list. Tooling enforces inheritance and publication eligibility deterministically. CRAP does not interpret law or provider contracts. Existing legal obligations, provider restrictions and safety controls apply unchanged, and when one genuinely blocks work, the blocker is recorded once and independent work continues. See [governance](spec/governance.md).
