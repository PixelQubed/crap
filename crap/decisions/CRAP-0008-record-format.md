---
id: CRAP-0008
type: decision
title: Store records as Markdown with a strict front-matter subset
status: accepted
date: 2026-12-20
classification: public
proposed_by: [agent]
authority: SIGH-0005
refs: [CRAP-0003, CRAP-0010, SIGH-0006]
evidence: [EV-0002]
---

# CRAP-0008: Store records as Markdown with a strict front-matter subset

## Problem

Records must be readable by people, diffable in pull requests, and checkable by tools, with no database or service ([SIGH-0006](../sigh/SIGH-0006-integration-constraints.md)). The format has to carry a few machine-readable fields without making the prose secondary.

## Human contribution

The owner set the constraints: structured records, references rather than duplication, deterministic tooling, and no database, service or cloud dependency. The owner has not reviewed this format individually. It was decided under the delegated scope in [SIGH-0005](../sigh/SIGH-0005-delegated-scope-for-foundational-work.md).

## Agent contribution

The agent chose the format: one Markdown file per record in a per-type folder, and a front-matter block limited to strings and lists of strings, parsed without a YAML library. It also chose identifiers with type prefixes, a JSON Schema for the front matter, required body sections per type, and a fifth record type, evidence (`EV`), so that origin and verification can be tracked per item of evidence.

## Alternatives

The agent recorded these when it wrote the decision. They were not discussed with the owner.

- Full YAML front matter, as most ADR tools use. Not chosen because it needs a parser dependency and allows constructs that make diffs and validation harder. Existing ADRs can be imported later ([PISS-0003](../piss/PISS-0003-interoperability-exports.md)).
- JSON records. Not chosen because they are poor for prose.
- Evidence as a field on decisions rather than its own type. Not chosen because one item of evidence often supports several records and needs its own verification state.

## Challenges

None recorded.

## Evidence

[EV-0002](../evidence/EV-0002-record-checker-tests.md): the parser rejects constructs outside the subset, and all of this repository's records validate.

## Decision

Records are Markdown files with a front-matter block in the strict subset defined in [records](../../docs/spec/records.md#format), validated against `schemas/record.schema.json`. Evidence is a record type of its own.

## Consequences

- Nested data cannot go in front matter. Anything richer belongs in the body or in a referenced file.
- The owner may revise this decision on review.

## Revisions

None.
