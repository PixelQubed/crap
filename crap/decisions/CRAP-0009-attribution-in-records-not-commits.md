---
id: CRAP-0009
type: decision
title: Attribute contributions in records, not in commit messages
status: accepted
date: 2026-12-20
classification: public
proposed_by: [agent]
authority: SIGH-0009
refs: [CRAP-0003, PISS-0003, SIGH-0011]
---

# CRAP-0009: Attribute contributions in records, not in commit messages

## Problem

Several projects attribute AI assistance with commit trailers (see [prior art](../../docs/prior-art.md#ai-contribution-disclosure)). Some developers, including CRAP's maintainer in their own workspaces, keep AI attribution out of commit messages. CRAP needs a position that works for both. This framing is Claude's.

## Human contribution

The owner approved the decision and gave their own rationale ([SIGH-0009](../sigh/SIGH-0009-approve-attribution-in-records.md)):

> Contribution attribution belongs in the structured provenance records, preserving my existing commit conventions.

## Agent contribution

Claude proposed the decision and the alternatives below. The rationale in "Alternatives" is Claude's.

## Alternatives

- Require trailers such as `Assisted-by:`. This is line-level and silent about reasoning, and it conflicts with projects that keep commits free of attribution.
- Forbid trailers. This needlessly excludes projects that already use them.

## Challenges

None recorded.

## Evidence

None.

## Decision

CRAP does not require attribution in commit messages. Contributions are described in records. Trailers, where a project uses them, may be cited as evidence, and emitting them is a possible interoperability feature ([PISS-0003](../piss/PISS-0003-interoperability-exports.md)). CRAP's own repository keeps its maintainer's commit conventions: commit messages carry no AI attribution, and the records carry it instead.

## Consequences

- The specification text in [CRAP decisions](../../docs/spec/crap.md#contribution-attribution) and the [contributing guide](../../CONTRIBUTING.md) is normative, no longer a recommendation.
- Records name the contributing agents where they are known, and the specification gains a [rationale attribution](../../docs/spec/crap.md#rationale-attribution) section ([SIGH-0011](../sigh/SIGH-0011-attribution-of-the-founding-brief.md)).

## Revisions

- 2026-12-20: proposed by Claude, with status `proposed` and authority `none`. The Decision section began "Recommended, not decided". Accepted by the owner the same day ([SIGH-0009](../sigh/SIGH-0009-approve-attribution-in-records.md)).
