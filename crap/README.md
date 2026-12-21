# CRAP's own records

CRAP is developed with CRAP. This folder is the project's own record store and its first case study.

## How this project is made

CRAP is directed by its human maintainer, who decides its architecture, licence and releases. The maintainer set its objectives, names, components and constraints in a founding brief, which they developed with ChatGPT (Lumen) under their direction ([SIGH-0011](sigh/SIGH-0011-attribution-of-the-founding-brief.md)). Claude, acting as coordinator under a delegated scope ([SIGH-0005](sigh/SIGH-0005-delegated-scope-for-foundational-work.md)), drafted the specification, tooling, documentation and these records. Decisions the maintainer made are accepted under their own SIGH records. Decisions an agent made under delegation say so. Agent recommendations that the maintainer has not yet decided stay `proposed`.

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
| [CRAP-0009: Attribute contributions in records, not in commit messages](decisions/CRAP-0009-attribution-in-records-not-commits.md) | accepted | maintainer |
| [CRAP-0010: Build the reference tooling on Node.js with no dependencies](decisions/CRAP-0010-zero-dependency-node-tooling.md) | accepted | agent, under delegation |
| [CRAP-0011: License code under MIT, documentation under CC BY 4.0 and templates under CC0](decisions/CRAP-0011-licence.md) | accepted | maintainer |
| [CRAP-0012: Accept voluntary funding through Ko-fi, with no restrictions](decisions/CRAP-0012-accept-voluntary-funding-through-ko-fi-with-no-restrictions.md) | accepted | maintainer |

## Whose words are whose

- Quoted text in SIGH records is the maintainer's own, or the founding brief's.
- The brief was developed jointly. Which of its sentences came from the maintainer and which from ChatGPT is not recorded.
- Everything unquoted was written by Claude, and is Claude's reasoning unless it is attributed to someone else.

Open proposals, challenges and evidence: run `node bin/crap.mjs list` from the repository root.

This store is public, as the repository is: [`config.json`](config.json) sets `"public": true`, so `crap check` refuses any record that is not publishable, and any redaction block ([public stores](../docs/spec/governance.md#public-stores)).
