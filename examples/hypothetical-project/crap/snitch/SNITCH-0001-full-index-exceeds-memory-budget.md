---
id: SNITCH-0001
type: challenge
title: A full index would exceed the memory budget
status: resolved
date: 2026-03-04
classification: public
challenger: human
challenged: agent
refs: [PISS-0001, CRAP-0001]
evidence: [EV-0001]
---

# SNITCH-0001: A full index would exceed the memory budget

*Fictional example.*

## Original position

The architect agent proposed a full in-memory index ([PISS-0001](../piss/PISS-0001-keep-a-full-in-memory-index.md)), estimating that it would use about 120 MB for 50,000 notes.

## Challenge

The maintainer doubted the estimate. Real notes often begin with pasted images and long tables, so the first paragraph is frequently large. The maintainer asked for a benchmark on real-shaped data before any implementation.

## Evidence

[EV-0001](../evidence/EV-0001-index-memory-benchmark.md): 410 MB at 50,000 notes, against a 300 MB budget.

## Resolution

Resolved on 6 March 2026 in the maintainer's favour. The proposal was rejected, and a lazy title index was designed instead ([CRAP-0001](../decisions/CRAP-0001-use-a-lazy-title-index.md)).

## What was learned

Size estimates for user content need real-shaped test data. The project added a generator for such data to its benchmark suite.
