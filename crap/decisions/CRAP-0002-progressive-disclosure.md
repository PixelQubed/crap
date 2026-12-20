---
id: CRAP-0002
type: decision
title: Disclose progressively at four levels, separate from access
status: accepted
date: 2026-12-20
classification: public
proposed_by: [human]
authority: SIGH-0003
refs: [CRAP-0004]
evidence: [EV-0003]
---

# CRAP-0002: Disclose progressively at four levels, separate from access

## Problem

Different readers need different depths of explanation. A user needs a sentence, a contributor needs the method, a reviewer needs decisions, and an auditor needs evidence. A single document either overwhelms the first or underserves the last. Deeper explanation also risks being mistaken for wider access to restricted material.

## Human contribution

In the founding brief, which the owner developed with ChatGPT (Lumen) under their direction and then issued ([SIGH-0011](../sigh/SIGH-0011-attribution-of-the-founding-brief.md)), the owner specified the four levels, their readers and contents, the separation of disclosure depth from information access, and the rule that disclosure never requires transcripts, private prompts, confidential data or internal model reasoning ([SIGH-0003](../sigh/SIGH-0003-make-progressive-disclosure-a-core-feature.md)). The brief described this as formalising "the progressive disclosure document already being planned".

## Agent contribution

ChatGPT (Lumen) helped the owner develop the founding brief that sets this out. Its contribution to this part is not recorded separately ([SIGH-0011](../sigh/SIGH-0011-attribution-of-the-founding-brief.md)). Claude wrote the [disclosure specification](../../docs/spec/disclosure.md) and the four level templates, and made levels 3 and 4 indexes over records rather than separate prose, so that they can be generated and filtered.

## Alternatives

A single disclosure document with sections was not chosen by the owner. No other alternatives are recorded.

## Challenges

None recorded.

## Evidence

[EV-0003](../evidence/EV-0003-search-for-the-planned-disclosure-document.md): Claude could not find the earlier planned progressive disclosure document. Its content is therefore unknown, and this decision was written from the founding brief alone. If the document is found, its content should be compared with this record and any difference recorded as a revision.

## Decision

CRAP defines four independently useful disclosure levels: public, methodology, decision history and evidence. Depth never grants access. Every level is filtered by classification and recipients ([CRAP-0004](CRAP-0004-retain-information-governance.md)).

## Consequences

- Levels 3 and 4 depend on export filtering, which is planned for P1.
- Disclosure needs curation. The templates help, but a person decides what goes into level 1 and level 2.

## Revisions

- 2026-12-20: the owner stated that the progressive disclosure methodology "originated through collaborative discussions". No separate document is assumed to exist, and the [disclosure specification](../../docs/spec/disclosure.md) is its canonical implementation from now on ([SIGH-0010](../sigh/SIGH-0010-origin-of-progressive-disclosure.md)). The Evidence section above is kept as it was written. Its suggestion to compare against a found document no longer applies.
