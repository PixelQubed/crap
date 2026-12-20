---
id: CRAP-0007
type: decision
title: Make Pi the first reference integration
status: accepted
date: 2026-12-20
classification: public
proposed_by: [human]
authority: SIGH-0001
refs: [SIGH-0006, PISS-0001, PISS-0004, CRAP-0006]
---

# CRAP-0007: Make Pi the first reference integration

## Problem

CRAP grew out of practice in a Pi-based agent environment. That environment needs a defined relationship with the new project. CRAP should not be a Pi feature, and it should not be designed without reference to the place where it is practised.

## Human contribution

In the founding brief, which the owner developed with ChatGPT (Lumen) under their direction and then issued ([SIGH-0011](../sigh/SIGH-0011-attribution-of-the-founding-brief.md)), the owner decided that "the existing Pi agentic environment will become the first reference integration of CRAP" ([SIGH-0001](../sigh/SIGH-0001-found-crap-as-an-independent-project.md)). The owner also set the constraints: preserve routing restrictions and specialist boundaries, complement the orchestration, avoid prompt growth and unnecessary agent calls, and keep the cost proportionate ([SIGH-0006](../sigh/SIGH-0006-integration-constraints.md)).

## Agent contribution

ChatGPT (Lumen) helped the owner develop the founding brief that sets this out. Its contribution to this part is not recorded separately ([SIGH-0011](../sigh/SIGH-0011-attribution-of-the-founding-brief.md)). Claude inspected the existing environment and mapped its practices to CRAP. Those practices are verbatim owner requirements, dated owner decisions, check gates, cross-family verification, routing boundaries, a tool-mention check and handovers. Claude then wrote the generic design in [integration/pi.md](../../docs/integration/pi.md). That design is a proposal, [PISS-0001](../piss/PISS-0001-pi-integration-design.md), and has not been accepted.

## Alternatives

None recorded for the relationship itself. Design alternatives belong in PISS-0001.

## Challenges

None recorded.

## Evidence

None yet. The integration is not implemented.

## Decision

Pi is CRAP's first reference integration. It is an adapter over the independent core ([CRAP-0006](CRAP-0006-remain-provider-independent.md)), and it adopts the environment's existing practices instead of duplicating them. The integration design remains a proposal until the owner accepts it.

## Consequences

- Machine-specific mapping lives in the maintainer's workspace, outside this repository.
- Implementation is in P1 and depends on `crap init` and evidence collection.
- Its cost is measured against [PISS-0004](../piss/PISS-0004-provenance-cost-stays-proportionate.md).

## Revisions

None.
