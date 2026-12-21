# Roadmap

Priorities, not dates. Each phase lists what it depends on. CRAP adds no database, background service, cloud dependency or agent framework unless a need is shown.

## P0: methodology and foundations

| Item | State |
|---|---|
| Repository and workspace | done |
| Integration with the existing methodology plan | done (outside this repository, in the maintainer's workspace) |
| Core specification: records, components, lifecycles | done, [docs/spec/](docs/spec/README.md) |
| Information governance | done, [governance](docs/spec/governance.md) |
| Progressive disclosure | done, [disclosure](docs/spec/disclosure.md) |
| Templates: records and disclosure levels | done, [templates/](templates/) |
| Initial decision records (dogfooding) | done, [crap/](crap/README.md) |
| Initial Pi integration design | done, [integration/pi.md](docs/integration/pi.md) |
| Record checker, creation, listing and inspection | done early (planned for P1), [cli.md](docs/cli.md) |
| Licensing | done, [CRAP-0011](crap/decisions/CRAP-0011-licence.md) |
| Pre-publication audit | done |
| Publication | done, 20 December 2026, [SIGH-0014](crap/sigh/SIGH-0014-owner-publishes-crap.md) |

## P1: practical tooling

Depends on P0. Order follows the dependencies.

1. **`crap init`** creates a project's record store and configuration. Done.
2. **Evidence tracking.** `crap collect` proposes draft EV records from test and gate output, and `validate` checks that EV `commits` exist in the repository. Depends on agreeing a neutral input format for check results.
3. **Deterministic information filtering.** The redaction markers and the eligibility filter, as a library function with tests. Exports depend on it.
4. **Disclosure generation.** `crap consolidate` regenerates level 3 and 4 indexes, and `crap export` writes filtered bundles. Depends on 3.
5. **Reference Pi integration.** The skill, the one-sentence instructions, the role mapping and the tool-check extension, done in the maintainer's environment. Depends on 1 and 2. Measured against the cost expectation in [PISS-0004](crap/piss/PISS-0004-provenance-cost-stays-proportionate.md).
6. **`archive` and `evacuate`**, non-destructive with manifests.
7. **Tests** for each of the above, with failure fixtures, as for the checker.

## P2: extended ecosystem

- CLI expansion: `analyse`, `review` and `promote`, and the opt-in verb-first shell integration ([cli.md](docs/cli.md#optional-verb-first-shell-integration), [PISS-0002](crap/piss/PISS-0002-opt-in-verb-first-shell-integration.md)).
- Further harness integrations, following [integration](docs/integration/README.md).
- Repository-level reporting and decision-history visualisation, from the same index used by `consolidate`.
- Optional CI integration: a documented `crap validate` step.
- Portable schemas, published with a stable `$id`.
- Interoperability: exports for VIBES, W3C PROV and commit trailers, and import from existing ADR folders ([PISS-0003](crap/piss/PISS-0003-interoperability-exports.md)).
- Migration tooling for schema changes.

## Not planned

- A hosted service or database.
- Capturing complete agent transcripts. Other tools do this; CRAP can cite them as evidence.
- Legal or licence interpretation.
