---
id: EV-0004
type: evidence
title: Review of Continuum and HALOS
status: current
date: 2026-12-20
classification: public
origin: documented
verification: partially-verified
---

# EV-0004: Review of Continuum and HALOS

## Claim

Continuum and HALOS, both identified by the owner, are related work.

**Continuum** is a research system that extracts decision traces from AI coding sessions into a knowledge graph. **HALOS** is a specification for recording human–AI provenance and attribution. HALOS overlaps substantially with CRAP: human primacy, decision provenance with a responsible human, AI inputs and rationale, and human responses to AI output.

Neither has CRAP's labelled speculation layer, challenge records in both directions, separate origin and verification states for evidence, or classification with inheritance and disclosure levels.

## Source

Claude read both repositories through the GitHub API on 20 December 2026: their repository metadata, READMEs and licence files, and for HALOS its principles and its provenance specifications v0.2 and v0.3. Claude did not install or run either project.

**Continuum** (<https://github.com/shehral/continuum>):

- Created January 2026 and last pushed April 2026.
- Its README describes it as a research project at Northeastern University's Khoury College of Computer Sciences.
- **What it does:** it extracts decisions passively from Claude Code conversation logs, and runs AI-guided interviews in seven stages (opening, trigger, context, options, decision, rationale, summary).
- **How decisions are stored:** in a knowledge graph with SUPERSEDES and CONTRADICTS relationships. A review queue lets people agree or disagree, with human rationale.
- **Other features:** hybrid and graph-aware search, and an MCP server for agents.
- **Infrastructure:** Next.js, FastAPI, PostgreSQL, Neo4j and Redis, with hosted LLM providers.
- **Licence:** "All rights reserved", for academic review and research collaboration only. CRAP can therefore draw on its ideas but not reuse its code or text.

**HALOS**, the Human–Agent Lineage and Origin Standard (<https://github.com/northharbor-dev/halos-spec>):

- Created March 2026 and last pushed April 2026.
- **Licence:** its licence file states CC BY 4.0.
- **Principles (v1.0, stable):**
  - human primacy;
  - ideas as assets;
  - attribution and provenance;
  - transparency of AI involvement;
  - ethical guardrails;
  - stable principles with evolving standards;
  - governance through proposal;
  - innovation with accountability.
- **Provenance records (v0.2 and v0.3):** JSON, conceptually aligned with W3C PROV. They hold:
  - a graph of entities, activities and relationships;
  - `decisions`, each with a responsible human, context, AI inputs (model, provider, contribution), rationale and outcome;
  - interaction semantics: the human response to AI output (accepted, modified, rejected, partial or pending);
  - roles and delegation;
  - policy evaluation traces;
  - governance policy references, as an array in v0.3.
- **Ecosystem:** it maps to CycloneDX and SLSA. Its stated non-goals include policy enforcement and access control.

The verification is partial. The descriptions are taken from each project's own documentation at the date above. The projects were not run, and their documentation may have changed since.

## Reproduction

Read the repositories at the URLs above. Results reflect their state on 20 December 2026.
