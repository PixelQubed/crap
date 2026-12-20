---
id: CRAP-0001
type: decision
title: Create CRAP as an independent methodology and toolset
status: accepted
date: 2026-12-20
classification: public
proposed_by: [human]
authority: SIGH-0001
refs: [SIGH-0002, SIGH-0005, CRAP-0006, CRAP-0007]
evidence: [EV-0001]
---

# CRAP-0001: Create CRAP as an independent methodology and toolset

## Problem

The owner had been practising a methodology for agent-assisted development in their own workspaces. Its rules were spread across agent instructions, workspace conventions and handovers. It was not written down as one method, and it could not be used outside the owner's own environment.

## Human contribution

The owner decided to formalise the methodology as an independent open-source project, chose its name, taglines and components, and directed the founding brief, developing it with ChatGPT (Lumen) and issuing it to Claude ([SIGH-0011](../sigh/SIGH-0011-attribution-of-the-founding-brief.md)). The brief defines its philosophy, components, disclosure levels, governance, evidence model, integration constraints, CLI direction and roadmap priorities ([SIGH-0001](../sigh/SIGH-0001-found-crap-as-an-independent-project.md), [SIGH-0002](../sigh/SIGH-0002-approve-the-names-and-the-component-ecosystem.md)). The underlying methodology came out of the owner's earlier work with agents. The history of that work before the brief is not recorded here and is unknown to this record.

## Agent contribution

Two agents contributed. ChatGPT (Lumen) helped the owner develop the founding brief, and which parts of it came from ChatGPT is not recorded. Claude, acting as coordinator in Claude Code, turned the brief into this repository: a specification, templates, a schema, a record checker, documentation, a prior-art survey ([EV-0001](../evidence/EV-0001-prior-art-survey-december-2026.md)) and these records, under the delegated scope in [SIGH-0005](../sigh/SIGH-0005-delegated-scope-for-foundational-work.md).

## Alternatives

Unknown. The brief records the owner's decision, not the alternatives the owner considered. Claude did not propose alternatives to creating the project.

## Challenges

None recorded.

## Evidence

[EV-0001](../evidence/EV-0001-prior-art-survey-december-2026.md), partially verified: related work exists for most individual ideas, but no work found combines them. This supports the project being distinct. It does not show that it is needed.

## Decision

CRAP is created as an independent project with its own repository, specification and tooling. It is independent of any harness, model, provider or editor ([CRAP-0006](CRAP-0006-remain-provider-independent.md)), and Pi is its first reference integration ([CRAP-0007](CRAP-0007-relationship-with-pi.md)).

## Consequences

- The repository must hold nothing private, because it is meant for public release. Machine-specific integration stays in the maintainer's workspace.
- The project must be usable on its own: documentation and tools cannot assume the owner's environment.
- A licence and the remote repository are still to be decided by the owner.

## Revisions

- 2026-12-20: the owner chose the licence ([CRAP-0011](CRAP-0011-licence.md)). The remote repository is still to be decided.
