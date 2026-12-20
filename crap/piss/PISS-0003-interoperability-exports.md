---
id: PISS-0003
type: proposal
title: Interoperability exports and imports
status: open
date: 2026-12-20
classification: public
origin: documented
verification: unverified
refs: [CRAP-0008, CRAP-0009]
evidence: [EV-0001]
---

# PISS-0003: Interoperability exports and imports

## Proposal

Add exports to formats found in the prior-art survey: VIBES inventories, W3C PROV, and commit trailers such as `Assisted-by:` for projects that use them. Add an import from existing ADR folders.

## Rationale

Projects already using these formats could adopt CRAP without discarding anything. The survey ([EV-0001](../evidence/EV-0001-prior-art-survey-december-2026.md)) shows these formats in active use or in draft.

## Assumptions

- Documented: each format's current specification is as described in [prior art](../../docs/prior-art.md).
- Unknown: how much of each format CRAP's records can fill without inventing data. For example, VIBES may expect activity data that CRAP deliberately does not keep.

## Validation

For each format, map the fields, and mark the ones that CRAP cannot fill honestly. Then build a round-trip test on the example project.

## Outcome

Open. It is planned for P2.
