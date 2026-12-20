---
id: PISS-0004
type: proposal
title: Provenance cost stays proportionate
status: open
date: 2026-12-20
classification: public
origin: inferred
verification: unverified
refs: [SIGH-0006, PISS-0001]
---

# PISS-0004: Provenance cost stays proportionate

## Proposal

The expectation is that, with the proportionality rules in the [methodology](../../docs/methodology.md#proportionality), keeping CRAP records adds little to the cost of agent-assisted work. Proposed thresholds, to be confirmed by the owner:

- under 2% more tokens per session;
- no additional agent calls;
- no more than one record for every few significant changes.

## Rationale

The owner requires the cost to remain "proportionate to the significance of the decision" ([SIGH-0006](../sigh/SIGH-0006-integration-constraints.md)). A stated, testable expectation stops that requirement being judged only by impression.

## Assumptions

- Inferred: the always-loaded instruction stays at one or two sentences.
- Unknown: the real ratio of significant decisions to routine changes in the reference environment.
- The thresholds above are the agent's proposal, not measurements.

## Validation

Measure them during the reference integration trial in [PISS-0001](PISS-0001-pi-integration-design.md), against comparable sessions without CRAP, with the revision and environment recorded.

## Outcome

Open. No measurements exist yet.
