---
id: CRAP-Ra45d31773169b1d6fabef0a6
type: decision
title: Find the store from any subfolder and create it only with crap init
status: proposed
date: 2026-12-21
classification: public
proposed_by: [agent]
authority: none
refs: []
evidence: []
---

# CRAP-Ra45d31773169b1d6fabef0a6: Find the store from any subfolder and create it only with crap init

## Problem

`resolveCrapDir` half-recognised a store: a folder named `crap` counted as the store only when `crap/decisions` existed, although the specification lets empty type folders be omitted, and otherwise `/crap` was appended. From a fresh project, `crap new piss "First proposal"` wrote `./crap/piss/...`, and `crap new crap "First decision" ./crap` then wrote `./crap/crap/decisions/...`, so each `check` saw a different single record. Every command also looked for `./crap` in the folder it was run from, so a command run in a subfolder read nothing, and `new` silently created a second store there. A root `check` in a monorepo passed while a package's own store had errors, and nothing told the reader that it had not been read. There was no `init`, no `--version`, and a README quick start that wrote into CRAP's own repository instead of the reader's project.

## Human contribution

On 20 December 2026 the maintainer asked for a plan to fix the findings of a review of the tool, and later to start this part of it. Asked "Run in a subfolder, `crap new` today silently creates a second store such as crap/crap/. When no store is found, should `crap new` be allowed to create one?", the maintainer chose "No, add crap init", the option the agents had recommended.

## Agent contribution

A coordinating AI agent planned the change from an internal review of the tool and wrote the brief. An implementing AI coding agent wrote the store lookup, `init`, the nested-store warning, `--version`, the tests, the documentation and this record, and chose the details below within the brief. The reasoning here is the agents', not the maintainer's.

## Alternatives

- Let `new` create a store when none is found, as before. Rejected by the maintainer: it creates a stray store from any subfolder.
- Search upwards without limit. Rejected by the agents: a store in a parent of the repository would adopt the project's records. The walk stops at the repository root, the first folder with `.git`.
- Search upwards from an explicit project argument. Rejected by the agents: an argument names the project, so it is used as given.
- Report a nested store as an error. Rejected by the agents: a deliberate monorepo layout is not a fault in the records. It is a warning that fails only with `--strict`.
- Skip folders such as `examples/` when looking for nested stores. Rejected by the agents: it hides real stores. A store is acknowledged by listing its project folder under `nested` in `config.json` instead. This is an addition to the configuration format that the maintainer has not been asked about.
- Leave out the generated `crap/README.md`. Rejected by the agents: Git does not keep empty folders, so a fresh clone would otherwise have only `config.json`.

## Challenges

None recorded.

## Evidence

No EV record. Observed by the implementing agent and not yet checked by a human: the tests cover discovery from a subfolder for `check`, `list`, `inspect` and `new`; the `.git` boundary, as a folder and as a file; a store folder given as the argument when it holds only `config.json` or only `piss/`; a PISS and a decision, the second with `./crap`, ending up in one store; `new` with no store exiting 2 and creating nothing; `init`, its refusals and `--nested`; the `store.nested` warning at the root and the package's own errors when checked directly; and `--version`.

## Decision

A store is a folder named `crap` that holds `config.json` or any of the five type folders. With a project argument, a command uses the argument if it is a store, otherwise `<argument>/crap`, and never looks above it. Without one, it walks up from the current folder to the repository root. When there is no store, it stops with `store.missing` and exit 2, and says to run `crap init`. Only `crap init [project]` creates a store, with `config.json`, a short `README.md` and the five type folders, and it refuses when a store already covers the folder unless `--nested` is given. `check` reports each other store below the project as a `store.nested` warning. `crap --version` and `crap version` print the version from `package.json`. The README quick start targets the reader's own project. The details are in [the CLI design](../../docs/cli.md#finding-the-store).

## Consequences

Commands work from any subfolder, and no command creates a stray store. A script that relied on `new` creating `crap/` must run `crap init` first. A root `check` of a monorepo warns once per nested store, which fails it under `--strict`; CRAP's own `config.json` lists its example project under `nested` so that its own strict check stays clean. The nested search reads every folder of the project except `.git` and `node_modules`, which costs a directory walk on each `check`. A folder named `crap` that has neither `config.json` nor a type folder is not a store.

## Revisions

None recorded.
