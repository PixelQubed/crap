---
id: CRAP-0011
type: decision
title: License code under MIT, documentation under CC BY 4.0 and templates under CC0
status: accepted
date: 2026-12-20
classification: public
proposed_by: [agent]
authority: SIGH-0008
refs: [CRAP-0001, SIGH-0005]
---

# CRAP-0011: License code under MIT, documentation under CC BY 4.0 and templates under CC0

## Problem

CRAP is meant for public release, and it contains three kinds of material: code, prose that describes a methodology, and templates that people copy into their own repositories. One licence fits all three poorly. The founding brief said not to choose a binding licence without confirming the owner's preferences ([SIGH-0005](../sigh/SIGH-0005-delegated-scope-for-foundational-work.md)).

## Human contribution

The owner chose the licence split ([SIGH-0008](../sigh/SIGH-0008-owner-chooses-the-licence.md)). The two options offered were the split and MIT for everything. The owner gave no further reasons.

## Agent contribution

Claude checked the licences the owner already uses: MIT for most of their tools, and GPL for one application. It recommended this split, with reasons. Code under MIT eases adoption. Prose under CC BY 4.0 keeps attribution when the methodology is reused. Templates under CC0 allow copying without friction. Claude then applied the choice: `LICENSE`, `LICENSE-DOCS.md`, `LICENSE-TEMPLATES.md`, and `"license": "MIT"` in `package.json`.

## Alternatives

These were offered with the recommendation:

- MIT for everything. It is simpler, but it is a software licence applied to prose.
- Apache-2.0 for the code. It adds a patent grant, which matters little here.
- GPL for the code. It keeps the tool's improvements open, but it discourages adoption.

## Challenges

None recorded.

## Evidence

None. This is a licensing choice.

## Decision

| Part | Licence |
|---|---|
| `bin/`, `lib/`, `tests/`, `package.json` | MIT |
| `docs/`, `crap/`, root Markdown files | CC BY 4.0 |
| `templates/`, `schemas/`, `examples/` | CC0 1.0 |

The copyright holder is named as PixelQubed. The Creative Commons licences are applied by notice, with a link to their official legal code.

## Consequences

- Contributions are accepted under the licence of the part they change ([CONTRIBUTING](../../CONTRIBUTING.md)).
- Moving a file between parts, for example turning documentation into a template, changes its licence. Record such moves.
- `package.json` stays `private`, because publishing is not authorised.

## Revisions

- 2026-12-20: the owner confirmed PixelQubed as the copyright holder, and asked for the complete Creative Commons legal texts to be included for offline use ([SIGH-0012](../sigh/SIGH-0012-copyright-holder-and-licence-texts.md)). They are in `LICENSES/`, unmodified. `package.json` now gives the licence as the SPDX expression `MIT AND CC-BY-4.0 AND CC0-1.0`, so that package metadata covers all three parts.
