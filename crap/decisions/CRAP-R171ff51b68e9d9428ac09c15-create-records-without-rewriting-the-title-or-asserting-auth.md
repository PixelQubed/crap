---
id: CRAP-R171ff51b68e9d9428ac09c15
type: decision
title: Create records without rewriting the title or asserting authorship
status: proposed
date: 2026-12-21
classification: public
proposed_by: [agent]
authority: none
refs: []
evidence: []
---

# CRAP-R171ff51b68e9d9428ac09c15: Create records without rewriting the title or asserting authorship

## Problem

`crap new` filled in its template with a chain of text replacements. JavaScript read `$&`, `` $` ``, `$'` and `$$` in a title as replacement patterns, and a later pass replaced `{{date}}` or `{{id}}` typed in a title. Only line feeds were removed, so a carriage return in a title started a new front-matter line: a title could add a field such as `declassified_by`, and the forged record could pass `check`. Titles starting with `[` or a quote were read back differently, and titles outside 3 to 120 characters were written, yet `new` reported success. `inspect` printed list items without quotes, so `["QA, EU", Dev]` read back as three items. Control and bidirectional characters were printed raw. A title with no ASCII letters gave a file named `<id>-.md`, and a record was written in place, so a reader could see it half written.

The templates also asserted facts nobody had stated: every new decision said an agent proposed it, and new proposals and evidence claimed an origin. New records always used the `project` classification, even in a store whose configured list did not have it.

## Human contribution

On 20 December 2026 the maintainer asked for a plan to fix the findings of a review of the tool, and later to start this part of it. Asked "New records currently default to `proposed_by: [agent]` and `origin: observed`, asserting authorship and an observation nobody stated. What should `crap new` write by default?", the maintainer chose "Neutral, optional --by", the option the agents had recommended.

## Agent contribution

A coordinating AI agent planned the change from an internal review of the tool and wrote the brief. An implementing AI coding agent wrote the writer, the formatter, the tests, the documentation and this record, and chose the details below within the brief. The reasoning here is the agents', not the maintainer's.

## Alternatives

- Strip or replace unsafe characters in titles. Rejected by the agents: content supplied by the user is stored exactly or refused, never silently changed.
- Refuse titles that need quoting, such as `[UI] Cache choice`. Rejected by the agents: the parser already reads quoted values, so quoting keeps such titles usable.
- Change the front-matter grammar, for example to YAML escapes. Left for later work; the formatter uses only the quoting the current parser reads.
- Keep `proposed_by: [agent]` and `origin: observed` or `inferred` as defaults. The maintainer chose neutral defaults with an optional `--by`.
- Fall back to another classification when `project` is not configured. Rejected by the agents: the author chooses a classification; the tool does not guess one.

## Challenges

None recorded.

## Evidence

No EV record. Observed by the implementing agent and not yet checked by a human: the tests cover titles with replacement patterns, placeholders, quotes, brackets, colons, commas, `#`, Chinese, Japanese and emoji; refused titles with line breaks, NUL, escape sequences, bidirectional controls and wrong lengths; a carriage return that tries to add `declassified_by`; seeded random titles and front-matter values that must be refused or read back exactly; the defaults, `--by` and `--classification`; option parsing; `inspect` output that reads back as the same values; and temporary files.

## Decision

`crap new` substitutes the template's placeholders in one pass, inserting the title as it is. It refuses, with exit 2 and before writing anything, a title that is empty, outside 3 to 120 code points, starts or ends with white space, or contains control characters, line or paragraph separators, invisible format characters other than the zero-width joiner, or a relative Markdown link. It writes the front matter through the formatter that `inspect` uses, which quotes a value whenever the parser would otherwise read it differently. It reads the rendered record back and checks it against the rules that apply to one record before writing it, through a temporary file linked into place. A title with no ASCII letters or digits gives `<id>.md`.

New decisions have `proposed_by: []`, and new proposals and evidence have `origin: unknown`. `--by human` or `--by agent` sets `proposed_by` on a decision. `--classification` chooses the classification; without it, `project` is used only if the store lists it. Each command accepts only its own options, written `--name value` or `--name=value`, and refuses anything else, so a misspelt option cannot change the classification or the project. Output escapes control and format characters. The details are in [the CLI design](../../docs/cli.md#creating-records).

## Consequences

Titles are stored as typed or refused, and a title can no longer add front-matter fields. Authors fill in `proposed_by` and `origin` themselves, so a record created and left unedited claims less. Stores without a `project` classification must pass `--classification`. An interrupted `new` can leave a temporary file, which `check` reports as a `store.temporary` warning. Where the file system has no hard links, the writer renames the temporary file after checking the name is free, which leaves a small race. On Windows, `new` warns when a record's path exceeds 259 characters; the 60-character slug limit is unchanged.

## Revisions

None recorded.
