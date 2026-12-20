---
id: PISS-0002
type: proposal
title: Opt-in verb-first shell integration
status: open
date: 2026-12-20
classification: public
origin: inferred
verification: unverified
refs: [CRAP-0006]
---

# PISS-0002: Opt-in verb-first shell integration

## Proposal

Offer the owner's preferred verb-first form (`check crap`, `inspect piss`) as an opt-in, session-scoped shell integration, as designed in [cli.md](../../docs/cli.md#optional-verb-first-shell-integration). The namespaced `crap <verb>` stays the interface for scripts, CI and documentation.

## Rationale

The owner's brief prefers the verb-first syntax for users, and it also forbids hijacking common commands, overwriting aliases or causing namespace collisions. A per-session module that skips any verb that already exists satisfies both.

## Assumptions

- Documented: `export` is a builtin in POSIX shells, so `export crap` cannot be offered there.
- Inferred: checking at load time is enough to avoid collisions, even though a command installed later in the session could be shadowed by a verb function loaded earlier.
- Unknown: whether users find the verb-first form more convenient than `crap <verb>` once it is subject to these limits.

## Validation

Build the PowerShell module and the POSIX script. Test them in clean shells, and in shells that already define each verb, and confirm that removing them restores the previous state exactly.

## Outcome

Open. It is planned for P2.
