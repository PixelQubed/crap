---
id: CRAP-0012
type: decision
title: Accept voluntary funding through Ko-fi, with no restrictions
status: accepted
date: 2026-12-20
classification: public
proposed_by: [human]
authority: SIGH-0013
refs: [CRAP-0009, SIGH-0011]
evidence: []
---

# CRAP-0012: Accept voluntary funding through Ko-fi, with no restrictions

## Problem

Whether CRAP accepts financial support, and on what terms.

## Human contribution

The owner decided the funding philosophy and gave the README wording, the badge wording and the Ko-fi address ([SIGH-0013](../sigh/SIGH-0013-owner-sets-the-voluntary-funding-policy.md)). The owner developed the humorous README wording with ChatGPT (Lumen), which checked the naming structure so that it lines up and that the naming conventions the project uses were not already taken. The owner approved the wording by issuing the instruction.

The owner asked that no further rationale or history be added, so none is recorded here.

## Agent contribution

ChatGPT (Lumen): as described above.

Claude, as coordinator, found the Ko-fi account in the owner's existing configuration: a `ko_fi: pixelqubed` entry in their GitHub profile repository's `FUNDING.yml`, and the same address in the README of another of their projects. It confirmed that the page resolves and names PixelQubed. It then added the configuration, the README section and the badge, and wrote these records.

## Alternatives

None recorded.

## Challenges

None recorded.

## Evidence

The checks Claude ran on 20 December 2026, unverified by anyone else:

- `https://ko-fi.com/pixelqubed` returned HTTP 200, with the page title "Support PixelQubed" and the same address as its canonical link.
- The badge image returned HTTP 200 as SVG and contains the text "Financially support this CRAP".

## Decision

CRAP accepts voluntary financial support through Ko-fi at https://ko-fi.com/pixelqubed:

- `.github/FUNDING.yml` contains `ko_fi: pixelqubed`, GitHub's native Ko-fi support.
- The README has a badge, and a "Support Development" section in the owner's wording.

CRAP stays freely accessible and open source. Contributions are voluntary. There are no paywalls, premium features, donation requirements, artificial feature restrictions, recurring donation prompts, or advertisements or funding reminders in the command-line tool.

## Consequences

- The command-line tool prints nothing about funding. A test checks that `bin/` and `lib/` do not mention it.
- Any later change that would restrict features, ask for payment or add prompts needs a new decision from the owner.

## Revisions

None.
