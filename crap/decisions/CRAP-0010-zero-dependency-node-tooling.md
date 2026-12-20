---
id: CRAP-0010
type: decision
title: Build the reference tooling on Node.js with no dependencies
status: accepted
date: 2026-12-20
classification: public
proposed_by: [agent]
authority: SIGH-0005
refs: [CRAP-0006, CRAP-0008, SIGH-0006]
evidence: [EV-0002]
---

# CRAP-0010: Build the reference tooling on Node.js with no dependencies

## Problem

The reference tool must be easy to run anywhere, safe to adopt, and lightweight. The brief asks to avoid unnecessary dependencies and premature infrastructure ([SIGH-0006](../sigh/SIGH-0006-integration-constraints.md)).

## Human contribution

The owner set the constraints on dependencies and infrastructure. The owner has not reviewed this choice individually. It was decided under the delegated scope in [SIGH-0005](../sigh/SIGH-0005-delegated-scope-for-foundational-work.md).

## Agent contribution

The agent chose Node.js 22 or later, ES modules, the built-in test runner, and no packages. It also wrote a small JSON Schema interpreter that refuses unsupported keywords, so that the schema and the checker cannot drift silently.

## Alternatives

The agent recorded these when it wrote the decision. They were not discussed with the owner.

- Python. Equally viable. Node was chosen because it is already required by the maintainer's agent tooling, and because single-file scripts with no install step are simple in either language.
- Using a JSON Schema library such as Ajv. Not chosen, because it would add a dependency for a schema that uses about a dozen keywords.

## Challenges

None recorded.

## Evidence

[EV-0002](../evidence/EV-0002-record-checker-tests.md): the tests pass with no `node_modules` folder.

## Decision

The reference tooling is plain Node.js with no runtime or development dependencies.

## Consequences

- Any new dependency needs a decision record that shows the need.
- Other implementations are welcome ([CRAP-0006](CRAP-0006-remain-provider-independent.md)). The schema is standard JSON Schema.

## Revisions

None.
