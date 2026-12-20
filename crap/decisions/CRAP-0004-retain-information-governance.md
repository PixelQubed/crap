---
id: CRAP-0004
type: decision
title: Retain information governance as a core requirement
status: accepted
date: 2026-12-20
classification: public
proposed_by: [human]
authority: SIGH-0004
refs: [CRAP-0002, CRAP-0005]
evidence: [EV-0002]
---

# CRAP-0004: Retain information governance as a core requirement

## Problem

Provenance records refer to material that must not be published: private prompts, confidential data, personal information and restricted research. Without explicit handling, a record or an export could leak it. That would make people less willing to record honestly.

## Human contribution

The owner required governance to be retained as core, listed the classifications, and required recipients, inheritance, redaction, publication eligibility and provenance tracking, enforced deterministically where practical ([SIGH-0004](../sigh/SIGH-0004-retain-governance-without-legal-gates.md)). The word "retain" indicates that governance was already part of the owner's methodology. Its earlier form is not recorded here.

## Agent contribution

The agent specified the model in [governance](../../docs/spec/governance.md). Classifications are ordered and configurable. Inheritance follows `derived_from`, and plain references are not derivation. A human can declassify through a SIGH record. Recipients imply restriction. The agent implemented the inheritance, membership and recipients checks in `crap check`.

## Alternatives

The agent considered making every reference inherit classification. It did not choose this, because a public decision could then never cite restricted evidence even by id, and reviewers would lose the fact that the evidence exists.

## Challenges

None recorded.

## Evidence

[EV-0002](../evidence/EV-0002-record-checker-tests.md): tests show that inheritance violations are reported, that declassification through SIGH is accepted, and that a reference to restricted evidence is allowed.

## Decision

Every record has a classification from a configured ordered list. Derived content inherits the most restrictive source classification unless a human declassifies it. Publication eligibility is decided by configuration, never by a model.

## Consequences

- Classifications describe intent. Workspace permissions remain the stronger boundary.
- Redaction and export filtering are specified but not yet implemented (P1).

## Revisions

None.
