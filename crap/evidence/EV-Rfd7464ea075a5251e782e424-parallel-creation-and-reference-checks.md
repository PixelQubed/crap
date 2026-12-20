---
id: EV-Rfd7464ea075a5251e782e424
type: evidence
title: Parallel creation and reference checks
status: current
date: 2026-12-20
classification: public
origin: observed
verification: verified
commits: []
---

# EV-Rfd7464ea075a5251e782e424: Parallel creation and reference checks

## Claim

The prior allocator issued duplicate IDs in independent stores. In the tested revision both branches retained their own records and authority references. The tests do not prove that random collisions are impossible.

## Source

Codex ran the CLI on Node.js 26.15.0 on Windows. At `bc0d6d2`, two empty projects produced `CRAP-0001`. Each passed alone. Combined, `check` rejected the duplicate but `inspect` returned one record. After the change a separate Git trial retained all ten same-title records from two branches. The [regression tests](../../tests/check.test.mjs) also cover eight simultaneous writers, mixed ID formats and ambiguous authorities.

## Reproduction

Run `npm test`. For the Git trial, create two branches from one empty commit in a scratch repository. On each branch use the updated CLI to create one record of each type with the same title, then commit the five files. Merge the branches and run `crap check --links`. Expect ten records and no problems.
