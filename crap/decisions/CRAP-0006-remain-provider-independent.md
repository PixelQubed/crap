---
id: CRAP-0006
type: decision
title: Remain independent of harness, model, provider and editor
status: accepted
date: 2026-12-20
classification: public
proposed_by: [human]
authority: SIGH-0001
refs: [CRAP-0007, CRAP-0010]
---

# CRAP-0006: Remain independent of harness, model, provider and editor

## Problem

A methodology tied to one harness or one model provider would be useless to anyone else, and would break when that tool changed.

## Human contribution

In the founding brief, which the owner developed with ChatGPT (Lumen) under their direction and then issued ([SIGH-0011](../sigh/SIGH-0011-attribution-of-the-founding-brief.md)), the owner required the methodology to "remain independent of any particular harness, model, provider or editor" while using Pi as the first reference integration ([SIGH-0001](../sigh/SIGH-0001-found-crap-as-an-independent-project.md)).

## Agent contribution

ChatGPT (Lumen) helped the owner develop the founding brief that sets this out. Its contribution to this part is not recorded separately ([SIGH-0011](../sigh/SIGH-0011-attribution-of-the-founding-brief.md)). Claude kept the specification free of harness concepts. Records are plain Markdown in the project's repository, and the tool is a dependency-free command ([CRAP-0010](CRAP-0010-zero-dependency-node-tooling.md)) that any agent or person can run. Harness-specific material is limited to [integration documents](../../docs/integration/README.md), and machine-specific configuration lives outside the repository. Records name agent roles, not vendors or models.

## Alternatives

None recorded.

## Challenges

None recorded.

## Evidence

None yet. Independence will be shown by a second harness integration (P2).

## Decision

The specification, record format and tooling do not depend on any harness, model, provider or editor. Integrations are adapters.

## Consequences

- Features that only one harness could support, such as reading a harness's session database, belong in integrations, not in the core.
- The Node.js runtime is a dependency of the reference tooling only. Other implementations may use anything.

## Revisions

- 2026-12-20: the agent contribution above said "Records name agent roles, not vendors or models." That was Claude's choice. It is superseded: following the owner's direction in [SIGH-0011](../sigh/SIGH-0011-attribution-of-the-founding-brief.md), records name the agents that contributed (for example ChatGPT, Claude) as well as their roles. Naming an agent in a record is data, and does not make the format depend on that provider.
