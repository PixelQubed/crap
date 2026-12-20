---
id: PISS-0001
type: proposal
title: Pi integration design
status: open
date: 2026-12-20
classification: public
origin: inferred
verification: unverified
refs: [CRAP-0007, SIGH-0006, PISS-0004, SIGH-0015]
---

# PISS-0001: Pi integration design

## Proposal

Integrate CRAP with the Pi environment as described in [integration/pi.md](../../docs/integration/pi.md). The integration has four parts:

- one sentence in the coordinator's standing instructions, and one in the shared worker rules;
- an on-demand `crap` skill;
- agents run the CLI through their existing shell tool;
- each role keeps a narrow recording duty, and restricted records are only named, never quoted, to routes that may not see them.

## Rationale

It reuses what the environment already does: verbatim owner requirements, dated owner decisions, check gates, cross-family verification, routing boundaries and handovers. It adds almost nothing to prompts, and no agent calls.

## Assumptions

- Inferred: agents will create records at the right threshold, given one sentence and an on-demand skill.
- Inferred: existing gate output can be turned into draft evidence without a model.
- Observed: the environment already records owner requirements verbatim and dated owner decisions, and already checks prompts for tools that roles lack.

## Validation

Run the integration on real work for a defined period, then compare it with the same kind of work without it. Measure records created, records later found missing or wrong, the added tokens per session, and the added time. The thresholds are set in [PISS-0004](PISS-0004-provenance-cost-stays-proportionate.md).

## Outcome

Open. On 20 December 2026 the owner approved a pilot in one workspace ([SIGH-0015](../sigh/SIGH-0015-owner-approves-the-pi-pilot.md)), and it was applied the same day. The skill was registered in that workspace only, not shared with every session, so that the pilot stays in scope. The trial against [PISS-0004](PISS-0004-provenance-cost-stays-proportionate.md) has not been run, so the proposal is not yet validated.
