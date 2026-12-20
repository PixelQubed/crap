---
id: SIGH-0006
type: authority
title: Integration and cost constraints
status: active
date: 2026-12-20
classification: public
kind: constraint
by: owner
---

# SIGH-0006: Integration and cost constraints

## Statement

The owner developed the founding brief with ChatGPT (Lumen), under their own direction, and issued it to Claude on 20 December 2026 ([SIGH-0011](SIGH-0011-attribution-of-the-founding-brief.md)). From the brief, section 8:

> Preserve all existing deliberate routing restrictions and specialist boundaries.
>
> CRAP must complement the existing orchestration architecture.

> Prefer progressive loading, structured records, references, incremental updates and deterministic tooling.
>
> The cost of maintaining provenance must remain proportionate to the significance of the decision.

The brief also lists what to avoid: excessive system prompt growth, repeated full-document ingestion, unnecessary agent calls, duplicate research, mandatory LLM-based classification where deterministic alternatives are sufficient, recording every trivial development action, excessive token consumption, and unnecessary startup overhead.

Section 14:

> Do not introduce a database, background service, cloud dependency or additional agent framework without demonstrated need.

## Scope

Constrains every integration and tool. This is context for decisions, not acceptance of any of them.
