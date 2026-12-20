# Prior art

CRAP builds on established practice. This page records what was found, what CRAP takes from it, and what CRAP adds. The survey was done in December 2026 by web search and reading primary pages. It is not exhaustive, and the descriptions summarise what those sources say about themselves. The evidence record is [EV-0001](../crap/evidence/EV-0001-prior-art-survey-december-2026.md).

## Decision records

| Work | What it is | Relation to CRAP |
|---|---|---|
| Architecture decision records (ADRs), after Michael Nygard, and formats such as MADR | Short documents recording a decision's context, decision and consequences | CRAP decisions are ADRs extended with contribution attribution, an explicit human authority, evidence with origin and verification, and lineage. ADR tooling conventions (numbered Markdown files in the repository) are kept deliberately. |
| [Mitos](https://pypi.org/project/mitos-adr/) and similar ADR tools aimed at coding agents | ADR management designed to be used by agents | Same territory, and evidence that agents and decision records work well together ([O'Reilly Radar](https://www.oreilly.com/radar/coding-agents-love-decision-records/)). CRAP adds the human-authority and speculation layers. |
| Agent memory and "keep the why" tools (for example Continuity, deciduous, Sundial, Mneme) | Persistent decision or context memory for agents | Aimed at agent recall. CRAP is aimed at human-readable provenance and accountability; agent memory may point at records but is not one. |

## AI contribution disclosure

| Work | What it is | Relation to CRAP |
|---|---|---|
| [Apache Software Foundation guidance](https://rai.apache.org/authored-by-tags.html) | Commit trailers marking AI-assisted contributions | Commit-level attribution. CRAP records contributions at the level of decisions. Trailers can be referenced as evidence, and emitting them is a possible interoperability feature. |
| [Linux kernel: coding assistants](https://docs.kernel.org/process/coding-assistants.html) | An `Assisted-by:` tag naming agent and model. Only humans certify the Developer Certificate of Origin. | The same principle as SIGH: a human takes responsibility, an agent does not. |
| [Ghostty `AI_POLICY.md`](https://raw.githubusercontent.com/ghostty-org/ghostty/main/AI_POLICY.md) and similar project policies | A project policy that requires disclosure and human verification | A level 2 methodology statement in CRAP's terms. CRAP supplies a structure for the evidence behind such a policy. |
| [Mitchell Hashimoto, "non-trivial vibing"](https://mitchellh.com/writing/non-trivial-vibing) | A worked account of building with agents, including what the human contributed | The kind of narrative CRAP's decision records aim to make routine and checkable |
| `ATTRIBUTION.md` and `AI-DECLARATION.md` proposals | File conventions declaring AI involvement | Level 1 disclosure. No `AI_ATTRIBUTION.md` convention was found. |
| [IBM AI Attribution Toolkit](https://research.ibm.com/blog/AI-attribution-toolkit) | A vocabulary and generator for statements of AI contribution | Close in spirit to CRAP's contribution descriptions, at the level of a whole work rather than individual decisions |
| [VIBES](https://itsavibe-ai.pages.dev/standards.html) (Verifiable Inventory of Bot-Engineered Signals) | A draft standard with assurance levels and signed inventories in a `.ai-audit/` folder | Verifiable records of agent activity. CRAP records reasoning and authority, not activity. A VIBES export is a possible interoperability feature. |

## Session and activity capture

| Work | What it is | Relation to CRAP |
|---|---|---|
| [Entire](https://docs.entire.io/cli/checkpoints) | Checkpoints that link agent sessions (transcripts, prompts, tool calls) to commits on a separate branch | A complete record of how. CRAP deliberately does not require transcripts ([disclosure](spec/disclosure.md#what-disclosure-never-requires)). An Entire checkpoint can be cited as level 4 evidence. |

## Provenance standards

| Work | Relation to CRAP |
|---|---|
| W3C PROV | A general model of entities, activities and agents. CRAP records can be mapped to PROV. A PROV export is a candidate for P2. |
| SLSA, in-toto, SPDX | Supply-chain provenance for builds and artefacts. They are complementary: they say how an artefact was built, and CRAP says why the design is what it is. |
| [Continuum Memory Architecture](https://arxiv.org/pdf/2601.09913) | Research on persistent agent memory. It is related to agent context, not to provenance records. |

## Not identified

The founding brief names **Continuum** and **HALOS** as related work. Neither could be identified with confidence. "HALOS" matched an unrelated rollout tool, and "Continuum" matched only the memory research above and similarly named tools. They are recorded as open in [SNITCH-0001](../crap/snitch/SNITCH-0001-continuum-and-halos-not-identified.md) until the references are supplied.

## What CRAP adds

No single work found combines these:

1. a human-authority record that decisions must cite before they count as accepted;
2. a separate, labelled layer for speculation that is checked to stay separate;
3. challenge records in both directions, human to agent and agent to human;
4. evidence with independent origin and verification states, and a rule against silent promotion;
5. information classification with inheritance, separated from disclosure depth;
6. contribution described by role and act, not measured.

The combination, with deterministic tooling, is CRAP's contribution. Each part has precedent above.
