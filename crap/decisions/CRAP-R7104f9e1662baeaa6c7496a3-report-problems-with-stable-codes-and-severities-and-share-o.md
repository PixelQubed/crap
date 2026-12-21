---
id: CRAP-R7104f9e1662baeaa6c7496a3
type: decision
title: Report problems with stable codes and severities, and share one loader across commands
status: proposed
date: 2026-12-20
classification: public
proposed_by: [agent]
authority: none
refs: []
evidence: []
---

# CRAP-R7104f9e1662baeaa6c7496a3: Report problems with stable codes and severities, and share one loader across commands

## Problem

`check`, `list` and `inspect` each read the store in their own way. A record that could not be parsed was named by `check` but silently left out by `list` and `inspect`, which still exited 0, so their output looked complete. Markdown files under `crap/` outside the five type folders, in subfolders, or with an upper-case extension were never read and never reported. `inspect` counted any front-matter value equal to an ID as a reference, including a title. An invalid `config.json` or a link target that could not be decoded ended in a stack trace. Every problem was a bare message with no code, so scripts could only match text, and there was no way to report something without failing the command. `check --links` read each record about two and a half times.

## Human contribution

On 20 December 2026 the maintainer answered two questions the coordinating agent put to them. Asked whether rules that need judgement should start as warnings or as errors, they chose "Warnings first". Asked what `list` and `inspect` should do on a partly readable store, they chose "Exit 1, still print". They asked for a plan to fix the findings of a review of the tool, and to start this part of it.

## Agent contribution

A coordinating AI agent planned the change from an internal review of the tool and wrote the brief. An implementing AI coding agent wrote the loader, the reference iterator, the diagnostic codes, the tests, the documentation and this record. The reasoning below is the agents', not the maintainer's.

## Alternatives

- Make every new rule an error from the start. The maintainer chose warnings first for rules that need judgement.
- Keep exit 0 for `list` and `inspect` on a partly readable store and only print a notice. The maintainer chose exit 1.
- Keep one loader per command. Rejected by the agents, because the commands disagreed about the same store.

## Challenges

None recorded.

## Evidence

No EV record. Observed by the implementing agent and not yet checked by a human: the test suite covers the malformed-store cases for all three commands, unrecognised files, inbound references, invalid configuration, undecodable links and JSON output. On a generated store of 1,000 records, `check --links` read record files 2,484 times before the change and 1,000 times after it.

## Decision

Read the store through one loader shared by `check`, `list` and `inspect`. Count only reference fields as references. Report every problem as a diagnostic with a stable code, a severity of `error` or `warning`, the file, and the line and ID where known. Errors exit 1. Warnings exit 0 unless `--strict` is given. A failure that stops a command exits 2 with one line and no stack trace. `list` and `inspect` print what they can read, report unreadable files on stderr and exit 1. A Markdown file under `crap/` that is not read as a record, other than `crap/README.md`, is a `store.unrecognised` warning. The codes are listed in [the CLI design](../../docs/cli.md#problems-and-exit-codes).

## Consequences

Scripts can match codes instead of message text, and later rules can start as warnings. `list` and `inspect` now fail on a partly readable store, so a script that relied on exit 0 there will see exit 1. Stores with stray Markdown files under `crap/` now see warnings. The code list is part of the interface: renaming a code is a breaking change.

## Revisions

None.
