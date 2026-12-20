# CRAP's own records

CRAP is developed with CRAP. This folder is the project's own record store and its first case study.

## How this project is made

CRAP is directed by its human maintainer, who set its objectives, names, components and constraints in a founding brief, and who decides its architecture, licence and releases. An AI agent, acting as coordinator under a delegated scope ([SIGH-0005](sigh/SIGH-0005-delegated-scope-for-foundational-work.md)), drafted the specification, tooling, documentation and these records. Decisions the maintainer made are accepted under their own SIGH records. Decisions an agent made under delegation say so. Agent recommendations that the maintainer has not yet decided stay `proposed`.

## Decisions

| Record | Status | Decided by |
|---|---|---|
| [CRAP-0001: Create CRAP as an independent methodology and toolset](decisions/CRAP-0001-create-crap.md) | accepted | maintainer |
| [CRAP-0002: Disclose progressively at four levels, separate from access](decisions/CRAP-0002-progressive-disclosure.md) | accepted | maintainer |
| [CRAP-0003: Separate CRAP, PISS, SNITCH and SIGH](decisions/CRAP-0003-separate-the-four-components.md) | accepted | maintainer |
| [CRAP-0004: Retain information governance as a core requirement](decisions/CRAP-0004-retain-information-governance.md) | accepted | maintainer |
| [CRAP-0005: Add no recurring legal or provider-interpretation gates](decisions/CRAP-0005-no-recurring-legal-gates.md) | accepted | maintainer |
| [CRAP-0006: Remain independent of harness, model, provider and editor](decisions/CRAP-0006-remain-provider-independent.md) | accepted | maintainer |
| [CRAP-0007: Make Pi the first reference integration](decisions/CRAP-0007-relationship-with-pi.md) | accepted | maintainer |
| [CRAP-0008: Store records as Markdown with a strict front-matter subset](decisions/CRAP-0008-record-format.md) | accepted | agent, under delegation |
| [CRAP-0009: Attribute contributions in records, not in commit messages](decisions/CRAP-0009-attribution-in-records-not-commits.md) | proposed | not yet decided |
| [CRAP-0010: Build the reference tooling on Node.js with no dependencies](decisions/CRAP-0010-zero-dependency-node-tooling.md) | accepted | agent, under delegation |
| [CRAP-0011: License code under MIT, documentation under CC BY 4.0 and templates under CC0](decisions/CRAP-0011-licence.md) | accepted | maintainer |

Open proposals, challenges and evidence: run `node bin/crap.mjs list` from the repository root.
