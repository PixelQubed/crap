# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## Unreleased

First published on 20 December 2026 as [PixelQubed/crap](https://github.com/PixelQubed/crap), at commit `bed659c` ([SIGH-0014](crap/sigh/SIGH-0014-owner-publishes-crap.md)).

### Fixed

- Independent branches and concurrent writers now allocate random IDs for all five record types. Existing numeric records remain valid. Upgrade all clients and CI before writing new records. Ambiguous IDs are reported instead of silently selecting one record.

### Added

- Specification 0.1 (draft): records, CRAP decisions, PISS proposals, SNITCH challenges, SIGH authority, evidence, information governance and progressive disclosure.
- Record schema `schemas/record.schema.json`.
- `crap` command: `check` (front matter, cross-record rules and links), `new`, `list` and `inspect`. No dependencies.
- Templates for the five record types and the four disclosure levels.
- Methodology, architecture, CLI design, harness integration and prior-art documents.
- CRAP's own founding records, and a clearly fictional example project.
- Attribution: records name the contributing agents and separate human from agent rationale. The founding brief's joint authorship is recorded ([SIGH-0011](crap/sigh/SIGH-0011-attribution-of-the-founding-brief.md)).
- Prior art: Continuum and HALOS reviewed ([EV-0004](crap/evidence/EV-0004-continuum-and-halos-review.md)).
- `SECURITY.md`; publication guards in the tests (machine paths, email addresses, licence files, line endings, exit codes).
- The public repository is `PixelQubed/crap`, in lower case. The README badge links to it, and the clone command, package metadata, schema `$id` and disclosure template use the new name.
- Voluntary funding through Ko-fi: `.github/FUNDING.yml`, a README badge and section, with no restrictions or prompts ([CRAP-0012](crap/decisions/CRAP-0012-accept-voluntary-funding-through-ko-fi-with-no-restrictions.md)).
- Licences: MIT for code, CC BY 4.0 for documentation and records, CC0 1.0 for templates, schemas and examples. The complete Creative Commons legal texts are in `LICENSES/`.
