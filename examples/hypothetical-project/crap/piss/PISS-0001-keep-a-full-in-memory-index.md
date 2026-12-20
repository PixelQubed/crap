---
id: PISS-0001
type: proposal
title: Keep a full in-memory index of every note
status: rejected
date: 2026-03-03
classification: public
origin: inferred
verification: refuted
refs: [SIGH-0001, SNITCH-0001, CRAP-0001]
evidence: [EV-0001]
---

# PISS-0001: Keep a full in-memory index of every note

*Fictional example.*

## Proposal

Load the title, tags and first paragraph of every note into memory at start-up, so that any note can be found and opened without touching the disk.

## Rationale

Proposed by the architect agent. Lookups become memory reads, which should make opening instant.

## Assumptions

- Inferred: 50,000 notes fit comfortably in the 300 MB budget.
- Inferred: start-up time stays acceptable.

## Validation

Benchmark memory and start-up time with 50,000 representative notes on the reference laptop.

## Outcome

Rejected on 6 March 2026. The benchmark ([EV-0001](../evidence/EV-0001-index-memory-benchmark.md)) refuted the memory assumption, as the maintainer had suspected ([SNITCH-0001](../snitch/SNITCH-0001-full-index-exceeds-memory-budget.md)). The record is kept because a future version without the memory budget may revisit the idea.
