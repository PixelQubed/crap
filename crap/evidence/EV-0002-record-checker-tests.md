---
id: EV-0002
type: evidence
title: Record checker tests
status: current
date: 2026-12-20
classification: public
origin: observed
verification: verified
---

# EV-0002: Record checker tests

## Claim

The record checker enforces the schema and the rules across records, and CRAP's own records, the example project and every Markdown link in the repository pass it.

## Source

Run on 20 December 2026, by Claude as coordinator, on the working tree that became the repository's initial commit, with Node.js 26.15.0 on Windows 11 and no installed packages:

- `npm test`: 12 tests, 12 passed. The tests cover:
  - missing, revoked and non-deciding authority;
  - verified inferences without evidence;
  - classification inheritance and declassification;
  - unknown fields, references and classifications;
  - misplaced records and recipients on public records;
  - the front-matter subset and the schema keyword guard;
  - broken links and anchors;
  - `crap new`;
  - CRAP's own records and the example project.
- `crap check --links`: 25 records, no problems, all links resolve.
- `crap check examples/hypothetical-project`: 6 records, no problems.
- A mutation check on a scratch copy pointed CRAP-0002's authority at a constraint record and misspelt a link in the methodology. The checker reported both and exited 1.

## Reproduction

From the repository root, with Node.js 22 or later and no installed packages:

```sh
npm test
node bin/crap.mjs check --links
node bin/crap.mjs check examples/hypothetical-project
```
