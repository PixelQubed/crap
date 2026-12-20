---
id: CRAP-0005
type: decision
title: Add no recurring legal or provider-interpretation gates
status: accepted
date: 2026-12-20
classification: public
proposed_by: [human]
authority: SIGH-0004
refs: [CRAP-0004]
---

# CRAP-0005: Add no recurring legal or provider-interpretation gates

## Problem

A provenance system could be turned into a compliance gate in which an agent judges, at every step, whether work is legally or contractually permitted. Such gates are unreliable, because agents are not qualified to interpret law or contracts. They also repeat the same escalation and stall work.

## Human contribution

In the founding brief, which the owner developed with ChatGPT (Lumen) under their direction and then issued ([SIGH-0011](../sigh/SIGH-0011-attribution-of-the-founding-brief.md)), the owner ruled out autonomous legal and provider-contract interpretation as recurring gates, stated that CRAP is not a legal certification system, kept existing obligations, restrictions and safety controls in force, and set the rule for genuine blockers: record them, do not repeat unchanged escalation, and continue independent work ([SIGH-0004](../sigh/SIGH-0004-retain-governance-without-legal-gates.md)). Why the owner decided this, beyond the brief's text, is not recorded.

## Agent contribution

ChatGPT (Lumen) helped the owner develop the founding brief that sets this out. Its contribution to this part is not recorded separately ([SIGH-0011](../sigh/SIGH-0011-attribution-of-the-founding-brief.md)). Claude wrote this into [governance](../../docs/spec/governance.md#what-crap-does-not-do) and the methodology. A genuine blocker is recorded once as a SNITCH or PISS record, or in the affected decision.

## Alternatives

None recorded.

## Challenges

None recorded.

## Evidence

None. This is a policy decision.

## Decision

CRAP contains no recurring gate that asks an agent to interpret law, licences or provider contracts. Existing obligations, provider restrictions and safety controls apply unchanged and are outside CRAP's scope.

## Consequences

- CRAP gives no assurance of legal compliance, and its documentation must not suggest otherwise.
- Harness integrations keep their own safety controls and routing restrictions. CRAP neither replaces nor relaxes them.

## Revisions

None.
