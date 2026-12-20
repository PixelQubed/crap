---
id: CRAP-0001
type: decision
title: Use a lazy title index
status: accepted
date: 2026-03-07
classification: public
proposed_by: [human, agent]
authority: SIGH-0002
refs: [SIGH-0001, PISS-0001, SNITCH-0001]
evidence: [EV-0001]
---

# CRAP-0001: Use a lazy title index

*Fictional example.*

## Problem

Notes must open instantly on an 8 GB laptop with 50,000 notes, within a 300 MB budget ([SIGH-0001](../sigh/SIGH-0001-notes-open-instantly.md)).

## Human contribution

The maintainer set the objective and the budget. They challenged the agent's memory estimate from their knowledge of real user content, and required a benchmark before implementation ([SNITCH-0001](../snitch/SNITCH-0001-full-index-exceeds-memory-budget.md)). They proposed indexing titles only, and accepted the final design ([SIGH-0002](../sigh/SIGH-0002-maintainer-accepts-lazy-index.md)).

## Agent contribution

The architect agent proposed the full index ([PISS-0001](../piss/PISS-0001-keep-a-full-in-memory-index.md)), and later designed the lazy loading of note bodies. An implementer agent wrote the benchmark and the index. A reviewer agent checked the cold-start path.

## Alternatives

- A full in-memory index: rejected, because it exceeds the budget ([EV-0001](../evidence/EV-0001-index-memory-benchmark.md)).
- An on-disk search index: deferred, because it is not needed to meet the objective.

## Challenges

[SNITCH-0001](../snitch/SNITCH-0001-full-index-exceeds-memory-budget.md): the maintainer challenged the memory estimate, and the benchmark supported them.

## Evidence

[EV-0001](../evidence/EV-0001-index-memory-benchmark.md), verified: 38 MB, and a 45 ms first open on cold start.

## Decision

Keep only note titles in memory. Load bodies on first open, and cache the most recently used notes.

## Consequences

- Full-text search needs a separate index later.
- The first open after a cold start is not instant, at 45 ms. The maintainer accepted this.

## Revisions

None.
