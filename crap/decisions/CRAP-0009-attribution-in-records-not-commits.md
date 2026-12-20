---
id: CRAP-0009
type: decision
title: Attribute contributions in records, not in commit messages
status: proposed
date: 2026-12-20
classification: public
proposed_by: [agent]
authority: none
refs: [CRAP-0003, PISS-0003]
---

# CRAP-0009: Attribute contributions in records, not in commit messages

## Problem

Several projects attribute AI assistance with commit trailers (see [prior art](../../docs/prior-art.md#ai-contribution-disclosure)). Some developers, including CRAP's maintainer in their own workspaces, keep AI attribution out of commit messages. CRAP needs a position that works for both.

## Human contribution

None yet. This is an agent recommendation and has not been reviewed by the owner.

## Agent contribution

The agent proposes that CRAP records contributions in decision records, at the level of decisions and roles, and treats commit trailers as optional evidence that a project may use or not.

## Alternatives

- Require trailers such as `Assisted-by:`. This is line-level and silent about reasoning, and it conflicts with projects that keep commits free of attribution.
- Forbid trailers. This needlessly excludes projects that already use them.

## Challenges

None recorded.

## Evidence

None.

## Decision

Recommended, not decided: CRAP does not require attribution in commit messages. Contributions are described in records. Trailers, where a project uses them, may be cited as evidence, and emitting them is a possible interoperability feature ([PISS-0003](../piss/PISS-0003-interoperability-exports.md)).

## Consequences

If accepted, the specification text in [CRAP decisions](../../docs/spec/crap.md#contribution-attribution) and [CONTRIBUTING](../../CONTRIBUTING.md) stays as written. Until then, both describe a recommendation.

## Revisions

None.
