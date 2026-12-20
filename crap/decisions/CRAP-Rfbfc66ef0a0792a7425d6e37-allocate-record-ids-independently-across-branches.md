---
id: CRAP-Rfbfc66ef0a0792a7425d6e37
type: decision
title: Allocate record IDs independently across branches
status: proposed
date: 2026-12-20
classification: public
proposed_by: [agent]
authority: SIGH-R63cc6102bf54d26e5e91ac56
refs: [CRAP-0008, CRAP-0010]
evidence: [EV-Rfd7464ea075a5251e782e424]
---

# CRAP-Rfbfc66ef0a0792a7425d6e37: Allocate record IDs independently across branches

## Problem

Two branches starting from the same state can choose the same next number. Different titles hide the conflict from Git. Identical files can collapse into a single record during a merge.

## Human contribution

The maintainer confirmed the parallel allocation problem and requested a fix. The choice of format remains a proposal.

## Agent contribution

Codex reproduced the collision, proposed random keys, implemented the changes and tested creation, merges and reference resolution.

## Alternatives

A local lock cannot coordinate independent clones. A central allocator would require coordination for offline work. Renumbering at merge time risks redirecting references to the wrong record.

## Challenges

The previous checker reported duplicates, but inspection returned the first match and the checker used the last match for reference lookups.

## Evidence

[Parallel creation and reference checks](../evidence/EV-Rfd7464ea075a5251e782e424-parallel-creation-and-reference-checks.md).

## Decision

Generate a 96-bit random key for each new record. Keep the type prefix and accept existing numeric IDs everywhere. Report ambiguous references without resolving them.

## Consequences

New IDs are longer and have no chronological ordering. A random collision remains possible. Consumers must update their readers before accepting new keys. Existing records and links need no migration.

## Revisions

None.
