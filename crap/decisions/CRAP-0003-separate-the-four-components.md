---
id: CRAP-0003
type: decision
title: Separate CRAP, PISS, SNITCH and SIGH
status: accepted
date: 2026-12-20
classification: public
proposed_by: [human]
authority: SIGH-0002
refs: [CRAP-0008]
---

# CRAP-0003: Separate CRAP, PISS, SNITCH and SIGH

## Problem

Decision records tend to mix established decisions, speculation, disagreements and statements of authority in one document. A reader then cannot tell what was decided from what was only proposed, or who was entitled to decide it.

## Human contribution

In the founding brief, which the owner developed with ChatGPT (Lumen) under their direction and then issued ([SIGH-0011](../sigh/SIGH-0011-attribution-of-the-founding-brief.md)), the owner defined the four components and their responsibilities, and approved their names ([SIGH-0002](../sigh/SIGH-0002-approve-the-names-and-the-component-ecosystem.md)). The owner specified that speculation must be distinguishable from findings, that rejected proposals with useful reasoning are kept, that disagreement must not be manufactured, and that human approval must never be fabricated.

## Agent contribution

ChatGPT (Lumen) helped the owner develop the founding brief that sets this out. Its contribution to this part is not recorded separately ([SIGH-0011](../sigh/SIGH-0011-attribution-of-the-founding-brief.md)). Claude gave each component its own identifier prefix, folder, front-matter fields and lifecycle, so that the separation is visible to people and checkable by tools. It made the "no fabricated approval" rule checkable: an accepted decision must name a SIGH record of a deciding kind. Those format choices are recorded in [CRAP-0008](CRAP-0008-record-format.md).

## Alternatives

No alternatives were recorded at the time. All types share one front-matter schema with a `type` field. The separation comes from the per-type prefix, folder, required fields and lifecycle, so an open proposal cannot be mistaken for a decision by a tool or a reader.

## Challenges

None recorded.

## Evidence

None beyond the specification and checker tests in [EV-0002](../evidence/EV-0002-record-checker-tests.md), which show that the separation rules are enforced.

## Decision

CRAP, PISS, SNITCH and SIGH are separate record types with separate lifecycles, linked by reference rather than copied.

## Consequences

- Moving from proposal to decision is an explicit act (`promoted`, `promoted_to`), not a quiet edit.
- Four record types, plus evidence, are more to learn than one. The templates and `crap new` keep the cost low.

## Revisions

None.
