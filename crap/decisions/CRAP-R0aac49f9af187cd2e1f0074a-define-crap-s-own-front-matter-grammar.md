---
id: CRAP-R0aac49f9af187cd2e1f0074a
type: decision
title: Define CRAP's own front-matter grammar
status: proposed
date: 2026-12-21
classification: public
proposed_by: [agent]
authority: none
refs: [CRAP-0008, CRAP-0010]
evidence: []
---

# CRAP-R0aac49f9af187cd2e1f0074a: Define CRAP's own front-matter grammar

## Problem

[CRAP-0008](CRAP-0008-record-format.md) described the front matter as "a strict subset of YAML", but the subset was never written down, and the parser did not follow YAML. A single-quoted `'It''s'` was stored as `It''s`. `\"` inside double quotes was kept as two characters. `#` comment lines, blank lines, tabs and YAML indicators such as `&`, `*`, `|` and `: ` were accepted, some with a meaning YAML does not give them. A line of `----`, `--- ` or `---x` closed the front matter. Records could therefore mean one thing to `crap` and another to a YAML reader, and another implementation had nothing exact to follow.

Around the grammar, the schema was lenient. A `date` of `2026-02-31` passed. A `## Heading` inside a code fence counted as a required section. Any field was accepted on any record type, so `authority:` could sit on an evidence record.

## Human contribution

On 20 December 2026 the maintainer was asked whether each field should be allowed only on the record types it belongs to, and whether a file named by its identifier alone, `<ID>.md`, should stay valid. The maintainer chose "Yes, per type (Recommended)", and "Keep ID.md, fix the spec (Recommended)": the options the agents had recommended.

On 21 December 2026, asked whether to start the next fix slices, the maintainer said:

> Start the slices now

The coordinating agent then asked: "CRAP's front matter is a YAML-like subset. Should single quotes and `#` comments stay?" The maintainer chose:

> CRAP-defined format

meaning: drop YAML compatibility and define CRAP's own simpler grammar. That was not the option the agents had recommended. The recommendation kept the YAML-compatible subset and specified it exactly: double quotes with `\"` and `\\`, single quotes with `''`, and `#` comments on whole lines only.

The maintainer has not reviewed the grammar's details, which are below.

## Agent contribution

A coordinating AI agent proposed the grammar's outline from an internal review of the tool: plain values, double-quoted values with `\"` and `\\` as the only escapes, lists in brackets, no single quotes, comments or block lists, duplicate keys an error, exact `---` delimiters, the earlier constructs reported as `frontmatter.legacy` (a warning in a store of format 0 and an error from format 1), no format change, and readability as YAML kept as a design note. It also set the rest of the work: calendar dates, headings in code fences, fields scoped to their type, and the writer's round trip. An implementing AI coding agent built it, and chose these details within that brief:

- The rules for a plain value: no space at either end, no YAML indicator as its first character, no `:` at its end, no `: ` or ` #` inside, and in a list between brackets no comma, bracket, brace or quote. The characters a value may hold are YAML's printable characters without the tab, the byte order mark, NEL and the Unicode line and paragraph separators.
- To keep `key:` followed by `  - item` lines, which the coordinating agent's outline left out. The [convention for lists and merges](../../docs/spec/records.md#lists-and-merges), added in the same round of work, writes one list entry per line so that parallel branches change different lines, and needs that form. It is for the maintainer to confirm.
- That every line earlier versions read and the grammar does not is read as they read it and reported, not only single quotes, comments and `''`: also blank lines, freer spacing such as `[a,b]` and `key:  value`, an empty `key:`, a backslash that is not an escape, a tab, and a value that starts with a YAML indicator. Only lines that no version read are `parse.frontmatter`. So a store of format 0 that passed before still loads, with warnings, and a value is never silently read another way.
- That `''` in single quotes stays two quotes, as earlier versions read it, rather than one, as YAML reads it, because changing it would silently change stored values. The message says so.
- That the format number stays 1 for now. Each line of the grammar reads as the specification of format 1 read it, as YAML, and as earlier versions of the tool read it, except a double-quoted value with `\"` or `\\`, where they keep the backslashes. No record they wrote holds one. Whether this raises the format is left to the maintainer, below.
- That a key may hold digits after its first letter, as the earlier parser allowed, where the coordinating agent's outline said lower-case letters and underscores. No field has a digit; the choice keeps a later field with one reported by name as an unknown field, not as unreadable front matter.
- That field scoping is in the schema, as `propertyNames` in each type's clause, applies in every format, like the rules of authority over time, and reports `schema.invalid` naming the type. `authority.placement` was removed, and `decides`, `revoked_by` and `revocation` on records of other types are no longer reported twice, because the schema now reports them. The schema reports one problem per field. Each type's clause now applies only to a record that has a `type`.
- That a `date` is checked with `format: "date"`, which the tool asserts, and that the tool refuses a `format` it does not implement and an `additionalProperties` other than `false`. Patterns are matched with Unicode semantics. Lengths were already counted in code points.
- That the section check uses the heading scanner of the decision digest, so a heading inside a fence is not a section, and a fence that is never closed runs to the end of the body and hides the sections after it. The redaction check of public stores keeps its own, opposite treatment of an unclosed fence, so that it misses no marker.
- That the templates quote their `{{id}}`, `{{title}}` and `{{date}}` placeholders, which the grammar does not allow as plain values.

After an independent review by another AI agent, the coordinating agent asked for these corrections, which the implementing agent made:

- A title with U+FFFE or U+FFFF, which the grammar cannot hold, stopped `crap new` with an `internal` error. Titles refuse both, and the writer turns any value it cannot write into a usage error.
- `check --since` dropped an earlier record that the grammar could not read, such as one closed by `--- `, so a SIGH record there counted as added and escaped the history rules. An earlier record is now read as earlier versions read it, and one that no version reads is reported as `history.unreadable`, and its successor at the same path is not taken for a new record.
- A plain value with a space other than U+0020 at an end, such as U+00A0 or U+3000, was read with it, where earlier versions removed it. Such a value is now outside the grammar, so it is read as before and reported. A test compares the two parsers on 20,000 generated documents, with the earlier parser kept as a fixture.
- A field outside its type is reported as such before anything wrong with its value. The hint for an empty legacy list item is to remove the line.

The reasoning here is the agents', not the maintainer's.

## Alternatives

- Keep the YAML-compatible subset, with single quotes and `#` comments, specified exactly. The agents' recommendation, not chosen by the maintainer.
- Full YAML through a parser. Rejected in CRAP-0008 and by [CRAP-0010](CRAP-0010-zero-dependency-node-tooling.md): it needs a dependency and allows constructs that make validation harder.
- Drop the `  - item` form, as the coordinating agent's outline did. Not done by the implementing agent, for the merge convention above.
- Make the earlier constructs errors in every format. Rejected: a store of format 0 that passed `check` would stop loading.
- Raise the store format. Not done, for the reason above.
- Make field scoping a warning in a store of format 0. Not done: the scan of this store and the example project found no record with a field outside its type, before and after the work that added `decides`, `revoked_by` and `revocation`.

## Challenges

None recorded.

## Evidence

No EV record. Observed by the implementing agent and not yet checked by a human, in `tests/frontmatter.test.mjs`:

- what the grammar reads, including both escapes, lists of each form, a digest entry with `:` and Unicode with the zero-width joiner;
- what no version reads;
- duplicate keys;
- 33 constructs of the earlier form, each read as earlier versions read it and reported at its line, as a warning at format 0, and as an error at format 1 while the record is still read;
- the delimiter variants `--- `, `----`, `---x` and `---` followed by a tab, before and after a real delimiter, and an unclosed block;
- 31 February, 29 February in leap and other years, and month 13;
- headings inside backtick, tilde and unclosed fences;
- every field of each type on every other type, and an unknown field;
- a comparison with the parser before the grammar, kept unchanged as a fixture from commit `71c517e`, over 20,000 generated documents with no backslash: every document that either parser reads, both read, with the same values. Non-ASCII spaces at the ends of a value, and the documented change for backslashes, are tested on their own;
- an earlier SIGH record closed by `--- ` or `----`, read by `check --since` and compared; and an earlier record no version reads, reported, while the decision rewritten with it still fails `history.decided`;
- a property test of 5,000 generated values with quotes, backslashes, colons, `#`, brackets, commas, leading dashes, Unicode and emoji with the zero-width joiner, each read back as the same value in the grammar, and of 2,000 generated titles through `crap new`;
- a SIGH record in single quotes, with a comment, rewritten in the grammar and checked with `check --since` against the commit before: no history problem.

Every record in this store and the example project, 55 in all, and the five templates are in the grammar, so no record was rewritten. That front matter in the grammar is also YAML 1.2 that reads each value as the same text was checked by reasoning against the YAML 1.2 productions for plain and double-quoted scalars and flow sequences, not with a YAML parser, which would be a dependency: the test lists the values a YAML reader would read otherwise, and checks that the writer quotes each one.

## Decision

Records keep their front matter in CRAP's own grammar, defined in [records](../../docs/spec/records.md#front-matter), in place of a subset of YAML. A value is plain, or in double quotes with `\"` and `\\` as the only escapes. A list is written between brackets, or as `  - item` lines after `key:`. Duplicate keys are an error. The delimiters are lines of exactly `---`. A line in the looser form that earlier versions read is read as they read it, and reported as `frontmatter.legacy`: a warning in a store of format 0 and an error from format 1. The store format stays 1 until the maintainer decides whether the change to backslashes raises it.

The schema lists the fields each record type may have, and any other field is an error that names the type. A reader refuses a field it does not know. A `date` exists in the calendar. A heading inside a code fence is not a section. A file named `<ID>.md` stays valid.

Once accepted, this decision supersedes CRAP-0008's choice of a YAML subset. Until then CRAP-0008 stays accepted.

## Consequences

Records mean the same to every reader that follows the specification. Code-hosting sites can still show the front matter as a table, though a YAML reader may give a value such as a date another type. A value with a tab or a control character cannot be written, and neither can an empty list item. A record that relied on a field outside its type, on a date that does not exist, or on a section heading inside a code fence now fails `check`. A store of format 1 with single quotes or comments fails until they are rewritten, and the message gives each line in the grammar.

This decision names CRAP-0008 in `refs`, not `supersedes`. A decision may name a predecessor in `supersedes` only when that predecessor names it back, and only an accepted decision can supersede one, so the lineage is written when the maintainer accepts this.

Left for the maintainer:

- Keeping the `  - item` form, against the coordinating agent's outline.
- Reading every earlier construct as before, with a warning or error, rather than only single quotes and comments.
- The store format. Keeping format 1 contradicts the rule in the [specification's changes](../../docs/spec/README.md#changes-in-02) that the format rises when an older reader would misread the store: an earlier version shows `\"` and `\\` literally in a value that this writer escapes, such as a title with a quote in it. The options are to raise the format to 2, so that earlier versions refuse such a store, or to keep format 1 with the exception documented. This is an open question for the maintainer. The code stays at format 1.
- That a key may hold digits.
- The removal of `authority.placement`, whose cases are now `schema.invalid`.
- That an unclosed code fence hides the sections after it.

## Revisions

None recorded.
