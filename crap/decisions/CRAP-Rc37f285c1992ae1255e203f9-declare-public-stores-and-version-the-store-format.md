---
id: CRAP-Rc37f285c1992ae1255e203f9
type: decision
title: Declare public stores and version the store format
status: proposed
date: 2026-12-21
classification: public
proposed_by: [agent]
authority: none
refs: []
evidence: []
---

# CRAP-Rc37f285c1992ae1255e203f9: Declare public stores and version the store format

## Problem

CRAP's repository is public, but nothing stopped a confidential or personal record from being committed to it: `crap check` passed any configured classification. The redaction markers of the specification take effect only in a filtered export, so a raw `crap:redact` block in a published repository publishes the text it marks. `crap new` also named every record after its title, so a title that may not be published reached file names, Git logs and listings even where the record itself was kept private.

Stores also carried no format version. When random identifiers arrived, an older copy of the tool rejected them without suggesting an upgrade, and its `crap new` wrote `CRAP-0NaN` files while exiting 0. Nothing lets an older tool recognise a store it cannot read.

## Human contribution

On 20 December 2026 the maintainer asked for a plan to fix the findings of a review of the tool, and later to start this part of it. The maintainer answered three questions, each with the option the agents had recommended:

- Asked "CRAP's repository is public, but `crap check` doesn't stop confidential or personal records from being committed there. Should a store be able to declare itself public, so that check refuses records that aren't publishable?", the maintainer chose "Yes, enable for CRAP".
- Asked "CRAP stores carry no format version. When random IDs arrived, older copies of the tool rejected the new IDs without suggesting an upgrade, and their `crap new` wrote `CRAP-0NaN` files while exiting 0. Where should a store record its format version?", the maintainer chose "In config.json, spec 0.2".
- Asked "The spec requires `<ID>-<slug>.md` file names, but the code also accepts a bare `<ID>.md`. Records that may not be published and non-Latin titles both need bare names, since their slug would leak or come out empty. Which should change?", the maintainer chose "Keep ID.md, fix the spec".

## Agent contribution

A coordinating AI agent planned the change from an internal review of the tool and wrote the brief, including the key names `public` and `format`, the problem codes, and that the example project stays a private store. An implementing AI coding agent wrote the configuration checks, the redaction scan, the changes to `crap new`, the tests, the documentation and this record, and chose the details below within the brief: how markers are told apart from code, that a public store with no publishable classification is invalid, that the format is read before any other key, and that a `null` format is invalid rather than absent. An independent reviewer then found that the first version could miss a marker: after an unclosed fence, after a fence inside an HTML comment, and in several contrived forms, and that it took quadratic time on some input. It also found that a `config.json` naming its own classifications without `publishable` was refused. The coordinating agent set the rule for the fixes, that in a public store a doubtful case is reported, and the implementing agent made them. The reasoning here is the agents', not the maintainer's.

## Alternatives

- Leave publication to reviewers. Offered and not chosen by the maintainer. Nothing then stops a record that may not be published.
- Make every store public by default. Rejected by the implementing agent: most stores belong to private projects, where restricted records are the point. `public` is opt-in, and `crap init` does not set it.
- Remove redaction blocks automatically in a public store. Rejected by the implementing agent: the text is already in the file and in its history. The check refuses the block, so the text is removed by a person.
- Match the redaction markers with one regular expression over the whole body. Rejected by the implementing agent: it reports documentation that shows the marker in code. The check reads closed fences and one-line code spans as code, and reports every other mention of `crap:redact`.
- Require the `<id>-<slug>.md` file name and remove `<id>.md`. Offered and not chosen by the maintainer. Records that may not be published, and titles without ASCII letters or digits, need the bare name.
- Check every commit of the history, or every outgoing commit, in `crap check`. Left out of this change by the coordinating agent's brief: a guard on each outgoing commit belongs to the hook that publishes them, and a check of history is planned separately. The specification now says that a check of only the current files is not enough.

## Challenges

None recorded.

## Evidence

No EV record. Observed by the implementing agent and not yet checked by a human: the tests cover CRAP's own store being public and clean; a `confidential` record and a redaction block failing in a public store; markers shown in closed fences and inline code passing, and text that only looks like code not hiding a marker; markers after an unclosed fence or a fence inside an HTML comment, and other mentions of `crap:redact` outside code, being reported; `crap/README.md` and other Markdown files under a public store being checked; the scan taking linear time on hostile input; the default `publishable` for a store without the `public` classification; `new` defaulting to the first publishable classification and refusing `--classification confidential` with exit 2 and nothing written; `<id>.md` for a record that is not publishable in a private store; `config.invalid` for a `public` that is not a boolean; and `config.format` with exit 2 for `check`, `check --all` with a nested store, `list`, `inspect` and `new` at format 2, with formats 0 and 1, an absent format, invalid formats and `init` writing format 1.

## Decision

`crap/config.json` may declare a store public with `"public": true`. In a public store, `check` reports a record whose classification is not publishable as a `publication.classification` error, and a redaction block in a record's body as a `publication.redaction` error, and `new` defaults to the first publishable classification and refuses any other. CRAP's own store is public; the example project is not. In any store, `new` names a record whose classification is not publishable by its identifier alone. `config.json` states the store's format as `"format"`, a whole number; a store without it is format 0. When `publishable` is not given it is `["public"]` if the store has that classification, and otherwise empty. The tool reads formats 0 and 1, `init` writes format 1, and every command stops with `config.format` and exit 2 on a higher format, saying to upgrade. The specification becomes version 0.2, whose changes are the random identifiers, the format, public stores and the file-name rule. The details are in [the CLI design](../../docs/cli.md#public-stores) and [governance](../../docs/spec/governance.md#public-stores).

## Consequences

A record that may not be published can no longer be committed to CRAP's repository without `check` failing. A check of the current files does not clean the history: an earlier commit still holds what it held, so a guard on publication must check each outgoing commit. A new record in a private store with the default `project` classification is now named `<id>.md`, so its title no longer shows in the file name; `--classification public` gives the slug back. An older tool still cannot recognise format 1, because it does not read the key; the marker protects stores from the next format change onwards. A project that writes a format the tool does not know is told to upgrade instead of being misread. The markers are found by a small reader of Markdown, not a full parser. Only closed fences that start their line, and code spans within one line outside HTML blocks, count as code. Every other occurrence of `crap:redact` in a published file, a comment or plain text, is reported, so a record or `crap/README.md` in a public store that mentions it must put the mention in code. Most remaining limits are false reports: a marker shown in a fence inside a block quote or an indented list item, or in a code span that crosses lines, is reported, and so is any mention of `crap:redact` in prose. A renderer can still read some contrived HTML differently from this reader, such as a tag that starts within a line, continues onto the next and holds a backtick there, so a review of what is published remains worthwhile.

## Revisions

None recorded.
